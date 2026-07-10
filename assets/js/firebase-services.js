import { auth, db } from './firebase-init.js';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updateEmail, updatePassword, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { setDoc, doc, getDoc, serverTimestamp, updateDoc, addDoc, collection, getDocs, query, where, deleteDoc, getCountFromServer } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";

const VALID_DEPARTMENTS = window.SL_DEPARTMENTS || [];
const VALID_YEARS = window.SL_YEARS || ['I', 'II', 'III'];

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

const DOCUMENT_CATEGORIES = [
  'Online Certificates',
  'Offline Certificates',
  'Academic Certificates',
  'Personal Documents',
];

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

const firebaseServices = {
  _assertReady: () => {
    if (!auth || !db) {
      const err = window.firebaseInitError || new Error('Firebase is not initialized. Missing/placeholder config.');
      throw err;
    }
  },

  _assertDepartment: (department) => {
    if (VALID_DEPARTMENTS.length && department && !VALID_DEPARTMENTS.includes(department)) {
      throw new Error('Please select a valid department.');
    }
  },

  _assertYear: (year) => {
    if (!VALID_YEARS.includes(year)) throw new Error('Please select a valid year.');
  },

  registerStudent: async (studentData) => {
    firebaseServices._assertReady();
    const { email, password, fullName, department, year, mobile } = studentData;
    const registerNumber = studentData.registerNumber?.trim();
    firebaseServices._assertDepartment(department);
    firebaseServices._assertYear(year);
    if (!isEmail(email)) throw new Error('Please enter a valid email address.');
    validatePassword(password);
    if (!email || !password || !fullName || !department || !year || !mobile || !registerNumber) {
      throw new Error('Please complete all required student registration fields.');
    }
    const duplicateRegisterQuery = query(collection(db, "users"), where("registerNumber", "==", registerNumber));
    const registerSnapshot = await getDocs(duplicateRegisterQuery);
    if (!registerSnapshot.empty) throw new Error('This register number is already registered.');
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
        registerNumber,
        email: email.trim(),
        phone: mobile.trim(),
        department: department,
        year,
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

  getDocumentById: async (docId, options = {}) => {
    firebaseServices._assertReady();
    const categories = options.category ? [options.category] : DOCUMENT_CATEGORIES;
    for (const category of categories) {
      const collectionName = getCollectionName(category);
      const documentSnapshot = await getDoc(doc(db, collectionName, docId));
      if (!documentSnapshot.exists()) continue;
      const data = documentSnapshot.data();
      if (options.uid && String(data.studentUid) !== String(options.uid)) return null;
      return { id: documentSnapshot.id, collectionName, category, ...data };
    }
    return null;
  },

  updateDocument: async (docId, category, data) => {
    firebaseServices._assertReady();
    const collectionName = getCollectionName(category);
    await updateDoc(doc(db, collectionName, docId), { ...data, updatedAt: serverTimestamp() });
  },

  deleteDocument: async (docId, category) => {
    firebaseServices._assertReady();
    const collectionName = getCollectionName(category);
    await deleteDoc(doc(db, collectionName, docId));
  },

  searchStudents: async (searchParams) => {
    firebaseServices._assertReady();
    let q = query(collection(db, "users"));
    if (searchParams.registerNumber) q = query(q, where("registerNumber", "==", searchParams.registerNumber));
    if (searchParams.name) q = query(q, where("fullName", ">=", searchParams.name), where("fullName", "<=", searchParams.name + '\uf8ff'));
    if (searchParams.department) q = query(q, where("department", "==", searchParams.department));
    if (searchParams.year) q = query(q, where("year", "==", searchParams.year));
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
    firebaseServices._assertYear(studentData.year);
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
      phone: studentData.phone?.trim() || studentData.mobile?.trim() || '',
      department: studentData.department,
      year: studentData.year,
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
    const categories = DOCUMENT_CATEGORIES;
    const allDocuments = {};
    for (const category of categories) {
      const collectionName = getCollectionName(category);
      const q = query(collection(db, collectionName), where("studentUid", "==", uid));
      const querySnapshot = await getDocs(q);
      allDocuments[collectionName] = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    }
    return allDocuments;
  },

  getStudentDocuments: async (uid) => {
    firebaseServices._assertReady();
    const categories = DOCUMENT_CATEGORIES;
    const allDocuments = [];
    for (const category of categories) {
      const collectionName = getCollectionName(category);
      const q = query(collection(db, collectionName), where("studentUid", "==", uid));
      const querySnapshot = await getDocs(q);
      querySnapshot.docs.forEach((documentSnapshot) => {
        allDocuments.push({ id: documentSnapshot.id, collectionName, category, ...documentSnapshot.data() });
      });
    }
    return allDocuments;
  },

  deleteStudent: async (studentId) => {
    firebaseServices._assertReady();
    const student = await firebaseServices.getStudentById(studentId);
    const uid = student?.uid || studentId;
    const documents = await firebaseServices.getStudentDocuments(uid);
    for (const documentRecord of documents) {
      await deleteDoc(doc(db, documentRecord.collectionName, documentRecord.id));
    }
    await deleteDoc(doc(db, "users", studentId));
  },

  getDashboardStats: async (uid = auth.currentUser?.uid) => {
    firebaseServices._assertReady();
    const categories = DOCUMENT_CATEGORIES;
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
    return {};
  },

  getDocumentTotals: async () => {
    firebaseServices._assertReady();
    const categories = DOCUMENT_CATEGORIES;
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
