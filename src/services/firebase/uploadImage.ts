'use client';

import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { v4 as uuidv4 } from 'uuid';
import { getFirebaseStorage } from '@/services/firebase/firebase';

// Cache-control para assets en Firebase Storage. Los archivos tienen nombre
// UUID unico (immutable), asi que los navegadores + CDNs pueden cachearlos 1 ano.
// Reduce egress de Firebase y latencia.
const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

export const uploadFile = async (file: File, path: string): Promise<string> => {
  const storageRef = ref(getFirebaseStorage(), `${path}/${uuidv4()}_${file.name}`);
  const snapshot = await uploadBytes(storageRef, file, {
    cacheControl: IMMUTABLE_CACHE,
    contentType: file.type || undefined,
  });
  return getDownloadURL(snapshot.ref);
};

export const uploadAttendancePhoto = async (
  photoBlob: Blob,
  employeeId: string,
): Promise<string> => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `attendance_${employeeId}_${timestamp}.jpg`;
  const storageRef = ref(getFirebaseStorage(), `attendance/${fileName}`);
  const snapshot = await uploadBytes(storageRef, photoBlob, {
    cacheControl: IMMUTABLE_CACHE,
    contentType: 'image/jpeg',
  });
  return getDownloadURL(snapshot.ref);
};
