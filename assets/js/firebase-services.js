import { auth, db } from './firebase-init.js';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updateEmail, updatePassword, deleteUser, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { setDoc, doc, getDoc, serverTimestamp, updateDoc, addDoc, collection, getDocs, query, where, deleteDoc, getCountFromServer, writeBatch } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";

const VALID_DEPARTMENTS = window.SL_DEPARTMENTS || [];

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

  registerStudent: async (studentData) => {
    firebaseServices._assertReady();
    const { email, password, fullName, registerNumber, department, cls, mobile, studentId } = studentData;
    firebaseServices._assertDepartment(department);
    if (!email || !password || !fullName || !registerNumber || !department || !cls || !mobile || !studentId) {
      throw new Error('Please complete all required student registration fields.');
    }
    const duplicateRegisterQuery = query(collection(db, "users"), where("registerNumber", "==", registerNumber.trim()));
    const duplicateStudentIdQuery = query(collection(db, "users"), where("studentId", "==", studentId.trim()));
    const [registerSnapshot, studentIdSnapshot] = await Promise.all([
      getDocs(duplicateRegisterQuery),
      getDocs(duplicateStudentIdQuery),
    ]);
    if (!registerSnapshot.empty) throw new Error('This register number is already registered.');
    if (!studentIdSnapshot.empty) throw new Error('This Student ID is already registered.');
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
    await sendEmailVerification(user);
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      fullName: fullName.trim(),
      registerNumber: registerNumber.trim(),
      email: email.trim(),
      phone: mobile,
      department: department,
      cls: cls,
      studentId: studentId.trim(),
      role: 'student',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return user;
  },

  registerTeacher: async (teacherData) => {
    firebaseServices._assertReady();
    const { email, password, fullName, teacherId, department, designation, phone } = teacherData;
    firebaseServices._assertDepartment(department);
    if (!email || !password || !fullName || !teacherId || !department || !designation || !phone) {
      throw new Error('Please complete all required teacher registration fields.');
    }
    const normalizedTeacherId = teacherId.trim().toUpperCase();
    const teacherIdRef = doc(db, "teacherIds", normalizedTeacherId);
    const existingTeacherId = await getDoc(teacherIdRef);
    if (existingTeacherId.exists()) {
      throw new Error('This Teacher ID is already registered.');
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
    await sendEmailVerification(user);
    const batch = writeBatch(db);
    batch.set(doc(db, "teachers", user.uid), {
      uid: user.uid,
      fullName: fullName.trim(),
      teacherId: normalizedTeacherId,
      email: email.trim(),
      phone: phone.trim(),
      department: department,
      designation: designation.trim(),
      role: 'teacher',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(teacherIdRef, {
      uid: user.uid,
      email: email.trim(),
      createdAt: serverTimestamp(),
    });
    try {
      await batch.commit();
    } catch (error) {
      await deleteUser(user);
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
    if (role === 'teacher') {
      const profile = await firebaseServices.getUserProfile(user.uid, 'teacher');
      if (profile?.teacherId) {
        await updateDoc(doc(db, "teacherIds", profile.teacherId), { email, updatedAt: serverTimestamp() });
      }
    }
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
    const collectionName = getCollectionName(docData.category);
    await addDoc(collection(db, collectionName), { ...docData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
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
    await deleteDoc(doc(db, collectionName, docId));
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
    const duplicateRegisterQuery = query(collection(db, "users"), where("registerNumber", "==", registerNumber));
    const duplicateStudentIdQuery = query(collection(db, "users"), where("studentId", "==", studentId));
    const [registerSnapshot, studentIdSnapshot] = await Promise.all([
      getDocs(duplicateRegisterQuery),
      getDocs(duplicateStudentIdQuery),
    ]);
    if (!registerSnapshot.empty) throw new Error('This register number is already registered.');
    if (studentId && !studentIdSnapshot.empty) throw new Error('This Student ID is already registered.');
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
