const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const express = require("express");
const multer = require("multer");

const app = express();
const port = Number(process.env.PORT) || 3000;
const backendDirectory = __dirname;
const frontendDirectory = path.resolve(backendDirectory, "../frontend");
const dataDirectory = process.env.DATA_DIRECTORY || path.join(backendDirectory, "data");
const uploadsDirectory = process.env.UPLOADS_DIRECTORY || path.join(backendDirectory, "uploads");
const inspectionsFile = path.join(dataDirectory, "inspections.json");
const maximumPhotoSize = 10 * 1024 * 1024;
const allowedStructuralElements = new Set([
  "Footing",
  "Column",
  "Beam",
  "Suspended Slab",
  "Retaining Wall",
  "Wall",
]);
const allowedCoverCodes = new Set([
  "Blue — 20 mm",
  "Green — 40 mm",
  "Red — 75 mm",
]);
const allowedChecklistItems = new Set([
  "Spacers properly placed",
  "GI tie wires secured",
  "Cover checked against specifications",
  "Formwork and reinforcement clean",
  "Spacer blocks stable",
]);
const allowedStatuses = new Set([
  "Approved for concrete pouring",
  "Hold — re-adjustment required",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maximumPhotoSize, files: 1, fields: 15, parts: 16, fieldSize: 6000 },
  fileFilter: (_request, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      callback(new Error("Please upload an image file."));
      return;
    }
    callback(null, true);
  },
});

let writeQueue = Promise.resolve();

function isNonEmptyString(value, maximumLength) {
  return typeof value === "string" && value.trim().length > 0 && value.length <= maximumLength;
}

function getImageType(buffer) {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "jpg";
  }
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (buffer.subarray(0, 6).toString("ascii").match(/^GIF8[79]a$/)) {
    return "gif";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function validateSubmission(body, photo) {
  if (!isNonEmptyString(body.projectName, 200)) {
    return "Project name and location are required (maximum 200 characters).";
  }
  if (!isNonEmptyString(body.inspectorName, 120)) {
    return "Inspector name is required (maximum 120 characters).";
  }
  if (!allowedStructuralElements.has(body.structuralElement)) {
    return "Select a valid structural element.";
  }
  if (!allowedCoverCodes.has(body.coverCode)) {
    return "Select a valid spacer color code and cover.";
  }

  const checklist = Array.isArray(body.checklist)
    ? body.checklist
    : body.checklist
      ? [body.checklist]
      : [];
  if (
    checklist.length !== allowedChecklistItems.size ||
    checklist.some((item) => !allowedChecklistItems.has(item)) ||
    new Set(checklist).size !== allowedChecklistItems.size
  ) {
    return "Verify all five pre-pour QA/QC checklist items.";
  }

  if (photo && !getImageType(photo.buffer)) {
    return "The uploaded file is not a supported JPEG, PNG, GIF, or WebP image.";
  }
  if (
    body.photoLogId !== undefined &&
    (typeof body.photoLogId !== "string" || body.photoLogId.length > 120)
  ) {
    return "Photo Log ID must be 120 characters or fewer.";
  }
  if (!photo && !isNonEmptyString(body.photoLogId, 120)) {
    return "Upload a pre-pour photo or enter a Photo Log ID.";
  }
  if (!allowedStatuses.has(body.inspectionStatus)) {
    return "Select a valid inspection status.";
  }
  if (body.comments !== undefined && (typeof body.comments !== "string" || body.comments.length > 5000)) {
    return "Comments must be 5,000 characters or fewer.";
  }

  return null;
}

async function saveInspection(inspection) {
  const operation = writeQueue.then(async () => {
    const stored = JSON.parse(await fs.readFile(inspectionsFile, "utf8"));
    stored.push(inspection);

    const temporaryFile = `${inspectionsFile}.${crypto.randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporaryFile, `${JSON.stringify(stored, null, 2)}\n`, {
        encoding: "utf8",
        mode: 0o600,
      });
      await fs.rename(temporaryFile, inspectionsFile);
    } catch (error) {
      await fs.unlink(temporaryFile).catch(() => {});
      throw error;
    }
  });

  writeQueue = operation.catch(() => {});
  await operation;
}

app.get("/api/health", (_request, response) => {
  response.json({ status: "ok" });
});

app.post("/api/inspections", upload.single("photo"), async (request, response, next) => {
  try {
    const validationError = validateSubmission(request.body, request.file);
    if (validationError) {
      response.status(400).json({ error: validationError });
      return;
    }

    const photoType = request.file ? getImageType(request.file.buffer) : null;
    const photoFilename = photoType ? `${crypto.randomUUID()}.${photoType}` : null;
    if (photoFilename) {
      await fs.writeFile(path.join(uploadsDirectory, photoFilename), request.file.buffer, {
        flag: "wx",
        mode: 0o600,
      });
    }

    const inspection = {
      id: crypto.randomUUID(),
      submittedAt: new Date().toISOString(),
      projectName: request.body.projectName.trim(),
      inspectorName: request.body.inspectorName.trim(),
      structuralElement: request.body.structuralElement,
      coverCode: request.body.coverCode,
      checklist: Array.isArray(request.body.checklist)
        ? request.body.checklist
        : [request.body.checklist],
      photoLogId: typeof request.body.photoLogId === "string"
        ? request.body.photoLogId.trim() || null
        : null,
      photoFilename,
      inspectionStatus: request.body.inspectionStatus,
      comments: request.body.comments?.trim() || "",
    };

    try {
      await saveInspection(inspection);
    } catch (error) {
      if (photoFilename) {
        await fs.unlink(path.join(uploadsDirectory, photoFilename)).catch(() => {});
      }
      throw error;
    }

    response.status(201).json({
      id: inspection.id,
      submittedAt: inspection.submittedAt,
    });
  } catch (error) {
    next(error);
  }
});

app.use(express.static(frontendDirectory));

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: "Photo must be 10 MB or smaller.",
      LIMIT_FILE_COUNT: "Only one photo can be uploaded.",
      LIMIT_UNEXPECTED_FILE: "Unexpected file field. Upload the photo using the photo field.",
      LIMIT_FIELD_VALUE: "A form field exceeds the maximum allowed length.",
    };
    response.status(400).json({
      error: messages[error.code] || "The form contains too many fields or files.",
    });
    return;
  }
  if (error.message === "Please upload an image file.") {
    response.status(400).json({ error: error.message });
    return;
  }

  console.error("Request failed:", error);
  response.status(500).json({ error: "The inspection could not be saved. Please try again." });
});

async function start() {
  await fs.mkdir(dataDirectory, { recursive: true });
  await fs.mkdir(uploadsDirectory, { recursive: true });
  try {
    await fs.access(inspectionsFile);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    await fs.writeFile(inspectionsFile, "[]\n", { encoding: "utf8", mode: 0o600 });
  }

  app.listen(port, () => {
    console.log(`QualityFirst backend listening on http://localhost:${port}`);
  });
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Backend startup failed:", error);
    process.exitCode = 1;
  });
}

module.exports = { app, validateSubmission };
