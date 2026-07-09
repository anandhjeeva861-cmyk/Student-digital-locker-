import { auth, db, storage } from './firebase-init.js';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updateEmail, updatePassword, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { setDoc, doc, getDoc, serverTimestamp, updateDoc, addDoc, collection, getDocs, query, where, deleteDoc, getCountFromServer } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-storage.js";

const VALID_DEPARTMENTS = window.SL_DEPARTMENTS || [];
const VALID_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const getCollectionName = (category) => {
  switch (category) {
    case 'Online Certificates':
      return 'onlineCertificates';
    case 'Offline Certificates':
      return 'offlineCertificates';
    case 'Academic Certificates':
      return 'academicCertificates';
    case 'Personal Documents':
      return 'personalDocuments';
    default:
      throw new Error('Invalid document category');
  }
};

const buildGeneratedId = (prefix, uid = '') => {
  const uniquePart = uid ? uid.slice(0, 8).toUpperCase() : Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${uniquePart}`;
};

const isEmail = (value = '') => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());

const validatePassword = (password = '') => {
  if (password.length < 8) throw new Error('Password must be at least 8 characters long.');
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error('Password must include both letters and numbers.');
  }
};

const sanitizeFileName = (fileName = 'document') => {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'document';
};

const getStoragePath = (uid, collectionName, fileName) => {
  return `documents/${uid}/${collectionName}/${Date.now()}-${sanitizeFileName(fileName)}`;
};

const firebaseServices = {
  _assertReady: () => {
    if (!auth || !db) {
      const err = window.firebaseInitError || new Error('Firebase is not initialized. Missing/placeholder config.');
      throw err;
    }
  },

  _assertStorageReady: () => {
    firebaseServices._assertReady();
    if (!storage) {
      throw new Error('Firebase Storage is not initialized. Check the Firebase storageBucket setting.');
    }
  },

  _assertDepartment: (department) => {
    if (VALID_DEPARTMENTS.length && department && !VALID_DEPARTMENTS.includes(department)) {
      throw new Error('Please select a valid department.');
    }
  },

  registerStudent: async (studentData) => {
    firebaseServices._assertReady();
    const { email, password, fullName, department, cls, mobile } = studentData;
    firebaseServices._assertDepartment(department);
    if (!isEmail(email)) throw new Error('Please enter a valid email address.');
    validatePassword(password);
    if (!email || !password || !fullName || !department || !cls || !mobile) {
      throw new Error('Please complete all required student registration fields.');
    }
    let userCredential;
    try {
      userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        throw new Error('This email address is already registered.');
      }
      throw error;
    }
    const user = userCredential.user;
    const generatedStudentId = buildGeneratedId('STU', user.uid);
    try {
      await sendEmailVerification(user);
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        fullName: fullName.trim(),
        registerNumber: generatedStudentId,
        email: email.trim(),
        phone: mobile.trim(),
        department: department,
        cls: cls.trim(),
        studentId: generatedStudentId,
        role: 'student',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      await deleteUser(user).catch(() => {});
      throw error;
    }
    return user;
  },

  registerTeacher: async (teacherData) => {
    firebaseServices._assertReady();
    const { email, password, fullName, department, designation, phone } = teacherData;
    firebaseServices._assertDepartment(department);
    if (!isEmail(email)) throw new Error('Please enter a valid email address.');
    validatePassword(password);
    if (!email || !password || !fullName || !department || !designation || !phone) {
      throw new Error('Please complete all required teacher registration fields.');
    }
    let userCredential;
    try {
      userCredential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        throw new Error('This email address is already registered.');
      }
      throw error;
    }
    const user = userCredential.user;
    const generatedTeacherId = buildGeneratedId('TCH', user.uid);
    try {
      await sendEmailVerification(user);
      await setDoc(doc(db, "teachers", user.uid), {
        uid: user.uid,
        fullName: fullName.trim(),
        teacherId: generatedTeacherId,
        email: email.trim(),
        phone: phone.trim(),
        department: department,
        designation: designation.trim(),
        role: 'teacher',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      await deleteUser(user).catch(() => {});
      throw error;
    }
    return user;
  },

  loginWithEmailAndPassword: async (email, password, role) => {
    firebaseServices._assertReady();
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    const userDoc = await getDoc(doc(db, collectionName, user.uid));
    if (userDoc.exists()) {
      const userData = userDoc.data();
      if (userData.role !== role) {
        await signOut(auth);
        throw new Error(`You are not authorized to login as a ${role}.`);
      }
    } else {
      await signOut(auth);
      throw new Error("User data not found.");
    }
    return user;
  },

  getUserRole: async (uid) => {
    firebaseServices._assertReady();
    const userDoc = await getDoc(doc(db, "users", uid));
    if (userDoc.exists()) return userDoc.data().role;
    const teacherDoc = await getDoc(doc(db, "teachers", uid));
    if (teacherDoc.exists()) return teacherDoc.data().role;
    return null;
  },

  getUserProfile: async (uid, role) => {
    firebaseServices._assertReady();
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    const userDoc = await getDoc(doc(db, collectionName, uid));
    return userDoc.exists() ? userDoc.data() : null;
  },

  updateUserProfile: async (uid, role, data) => {
    firebaseServices._assertReady();
    firebaseServices._assertDepartment(data.department);
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    const sanitized = { ...data };
    delete sanitized.uid;
    delete sanitized.role;
    delete sanitized.email;
    if (role === 'student') {
      delete sanitized.registerNumber;
      delete sanitized.studentId;
    }
    if (role === 'teacher') {
      delete sanitized.teacherId;
    }
    await updateDoc(doc(db, collectionName, uid), { ...sanitized, updatedAt: serverTimestamp() });
  },

  updateUserEmail: async (newEmail) => {
    firebaseServices._assertReady();
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in again to update your email.');
    const email = newEmail.trim();
    await updateEmail(user, email);
    const role = await firebaseServices.getUserRole(user.uid);
    if (!role) return;
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    await updateDoc(doc(db, collectionName, user.uid), { email, updatedAt: serverTimestamp() });
  },

  updateUserPassword: async (newPassword) => {
    firebaseServices._assertReady();
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in again to update your password.');
    await updatePassword(user, newPassword);
  },

  uploadDocument: async ({ file, title, description = '', category }) => {
    firebaseServices._assertStorageReady();
    const user = auth.currentUser;
    if (!user) throw new Error('Please sign in before uploading documents.');
    if (!title?.trim()) throw new Error('Please enter a document title.');
    if (!file) throw new Error('Please select a file.');
    if (!VALID_FILE_TYPES.includes(file.type)) {
      throw new Error('Only PDF, JPG, JPEG, and PNG files are allowed.');
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error('File size must be 5 MB or smaller.');
    }

    const collectionName = getCollectionName(category);
    const profile = await firebaseServices.getUserProfile(user.uid, 'student');
    if (!profile) throw new Error('Student profile was not found.');

    const storagePath = getStoragePath(user.uid, collectionName, file.name);
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, file, {
      contentType: file.type,
      customMetadata: {
        studentUid: user.uid,
        category,
      },
    });
    const fileUrl = await getDownloadURL(fileRef);

    const refDoc = await addDoc(collection(db, collectionName), {
      title: title.trim(),
      description: description?.trim() || '',
      category,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      fileSizeLabel: window.formatFileSize ? window.formatFileSize(file.size) : `${file.size} B`,
      fileUrl,
      storagePath,
      studentUid: user.uid,
      studentName: profile.fullName || '',
      registerNumber: profile.registerNumber || '',
      department: profile.department || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return refDoc.id;
  },

  addDocument: async (docData) => {
    firebaseServices._assertReady();
    if (!docData.studentUid) throw new Error('Please sign in before uploading documents.');
    if (!docData.title?.trim()) throw new Error('Please enter a document title.');
    if (!docData.fileUrl || !docData.fileName || !docData.fileType) throw new Error('Please select a valid document file.');
    const collectionName = getCollectionName(docData.category);
    await addDoc(collection(db, collectionName), {
      ...docData,
      title: docData.title.trim(),
      description: docData.description?.trim() || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  },

  getDocuments: async (uid, category) => {
    firebaseServices._assertReady();
    const collectionName = getCollectionName(category);
    const q = query(collection(db, collectionName), where("studentUid", "==", uid));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  updateDocument: async (docId, category, data) => {
    firebaseServices._assertReady();
    const collectionName = getCollectionName(category);
    await updateDoc(doc(db, collectionName, docId), { ...data, updatedAt: serverTimestamp() });
  },

  deleteDocument: async (docId, category) => {
    firebaseServices._assertReady();
    const collectionName = getCollectionName(category);
    const docRef = doc(db, collectionName, docId);
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
      const data = snapshot.data();
      if (data.storagePath && storage) {
        await deleteObject(ref(storage, data.storagePath)).catch(() => {});
      }
    }
    await deleteDoc(docRef);
  },

  searchStudents: async (searchParams) => {
    firebaseServices._assertReady();
    let q = query(collection(db, "users"));
    if (searchParams.registerNumber) q = query(q, where("registerNumber", "==", searchParams.registerNumber));
    if (searchParams.name) q = query(q, where("fullName", ">=", searchParams.name), where("fullName", "<=", searchParams.name + '\uf8ff'));
    if (searchParams.department) q = query(q, where("department", "==", searchParams.department));
    if (searchParams.cls) q = query(q, where("cls", "==", searchParams.cls));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  listStudents: async () => {
    firebaseServices._assertReady();
    const querySnapshot = await getDocs(collection(db, "users"));
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  getStudentById: async (studentId) => {
    firebaseServices._assertReady();
    const studentDoc = await getDoc(doc(db, "users", studentId));
    return studentDoc.exists() ? { id: studentDoc.id, ...studentDoc.data() } : null;
  },

  addStudentProfile: async (studentData) => {
    firebaseServices._assertReady();
    firebaseServices._assertDepartment(studentData.department);
    const registerNumber = studentData.registerNumber?.trim();
    const studentId = studentData.studentId?.trim();
    if (!registerNumber) throw new Error('Please enter a register number.');
    const duplicateRegisterQuery = query(collection(db, "users"), where("registerNumber", "==", registerNumber));
    const registerSnapshot = await getDocs(duplicateRegisterQuery);
    if (!registerSnapshot.empty) throw new Error('This register number is already registered.');
    if (studentId) {
      const duplicateStudentIdQuery = query(collection(db, "users"), where("studentId", "==", studentId));
      const studentIdSnapshot = await getDocs(duplicateStudentIdQuery);
      if (!studentIdSnapshot.empty) throw new Error('This Student ID is already registered.');
    }
    const ref = await addDoc(collection(db, "users"), {
      fullName: studentData.fullName?.trim() || '',
      registerNumber,
      email: studentData.email?.trim() || '',
      department: studentData.department,
      cls: studentData.cls || '',
      studentId: studentId || '',
      role: 'student',
      createdBy: auth.currentUser?.uid || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  },

  getAllDocumentsForStudent: async (uid) => {
    firebaseServices._assertReady();
    const categories = ['Online Certificates', 'Offline Certificates', 'Academic Certificates', 'Personal Documents'];
    const allDocuments = {};
    for (const category of categories) {
      const collectionName = getCollectionName(category);
      const q = query(collection(db, collectionName), where("studentUid", "==", uid));
      const querySnapshot = await getDocs(q);
      allDocuments[collectionName] = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
    return allDocuments;
  },

  getDashboardStats: async (uid = auth.currentUser?.uid) => {
    firebaseServices._assertReady();
    const categories = ['Online Certificates', 'Offline Certificates', 'Academic Certificates', 'Personal Documents'];
    const counts = {
      totalDocuments: 0,
      personalCount: 0,
      onlineCount: 0,
      offlineCount: 0,
      academicCount: 0,
    };
    const keyByCategory = {
      'Personal Documents': 'personalCount',
      'Online Certificates': 'onlineCount',
      'Offline Certificates': 'offlineCount',
      'Academic Certificates': 'academicCount',
    };
    for (const category of categories) {
      const docsQuery = uid
        ? query(collection(db, getCollectionName(category)), where("studentUid", "==", uid))
        : query(collection(db, getCollectionName(category)));
      const docsSnapshot = await getCountFromServer(docsQuery);
      const count = docsSnapshot.data().count;
      counts[keyByCategory[category]] = count;
      counts.totalDocuments += count;
    }
    return counts;
  },

  getTeacherDashboardStats: async () => {
    firebaseServices._assertReady();
    const studentsSnapshot = await getCountFromServer(collection(db, "users"));
    const teachersSnapshot = await getCountFromServer(collection(db, "teachers"));
    const documents = await firebaseServices.getDocumentTotals();
    return {
      totalStudents: studentsSnapshot.data().count,
      totalTeachers: teachersSnapshot.data().count,
      totalDocuments: documents.totalDocuments,
    };
  },

  getDocumentTotals: async () => {
    firebaseServices._assertReady();
    const categories = ['Online Certificates', 'Offline Certificates', 'Academic Certificates', 'Personal Documents'];
    let totalDocuments = 0;
    for (const category of categories) {
      const docsSnapshot = await getCountFromServer(collection(db, getCollectionName(category)));
      totalDocuments += docsSnapshot.data().count;
    }
    return { totalDocuments };
  },

  logout: async () => {
    firebaseServices._assertReady();
    await signOut(auth);
    ['sl_authenticated', 'sl_role', 'sl_user', 'sl_profile', 'sl_docs', 'sl_students'].forEach((key) => {
      localStorage.removeItem(key);
    });
  },

  sendPasswordReset: async (email) => {
    firebaseServices._assertReady();
    await sendPasswordResetEmail(auth, email);
  },

  waitForAuthUser: async () => {
    firebaseServices._assertReady();
    if (auth.currentUser) return auth.currentUser;
    return new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        unsubscribe();
        resolve(user);
      });
    });
  },
};

window.firebaseServices = firebaseServices;
window.dispatchEvent(new CustomEvent('firebase-ready'));
