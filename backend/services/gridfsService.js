const mongoose = require('mongoose');
const { Readable } = require('stream');

const BUCKET_NAME = 'billImages';

function getBucket() {
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection is not ready');
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: BUCKET_NAME });
}

function uploadBuffer({ buffer, filename, contentType, metadata = {} }) {
  return new Promise((resolve, reject) => {
    const bucket = getBucket();
    const uploadStream = bucket.openUploadStream(filename, {
      contentType,
      metadata,
    });

    uploadStream.on('error', reject);
    uploadStream.on('finish', () => {
      resolve({
        fileId: uploadStream.id,
        filename,
        contentType,
        size: buffer.length,
        uploadedAt: new Date(),
      });
    });

    Readable.from(buffer).pipe(uploadStream);
  });
}

async function getFileStream(fileId) {
  if (!mongoose.Types.ObjectId.isValid(fileId)) {
    return null;
  }

  const objectId = new mongoose.Types.ObjectId(fileId);
  const bucket = getBucket();
  const files = await bucket.find({ _id: objectId }).limit(1).toArray();

  if (!files.length) {
    return null;
  }

  return {
    file: files[0],
    stream: bucket.openDownloadStream(objectId),
  };
}

async function deleteFile(fileId) {
  if (!fileId || !mongoose.Types.ObjectId.isValid(fileId)) {
    return;
  }

  const bucket = getBucket();
  try {
    await bucket.delete(new mongoose.Types.ObjectId(fileId));
  } catch (err) {
    // Ignore if already deleted
    if (!/File not found/i.test(err.message)) {
      throw err;
    }
  }
}

module.exports = {
  uploadBuffer,
  getFileStream,
  deleteFile,
};
