import { auth, db } from './firebase-init.js';
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updateEmail, updatePassword } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-auth.js";
import { setDoc, doc, getDoc, serverTimestamp, updateDoc, addDoc, collection, getDocs, query, where, deleteDoc, getCountFromServer } from "https://www.gstatic.com/firebasejs/9.6.1/firebase-firestore.js";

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
  createNotification: async (uid, message) => {
    await addDoc(collection(db, "notifications"), {
      uid: uid,
      message: message,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  },

  registerStudent: async (studentData) => {
    const { email, password, fullName, registerNumber, department, cls, mobile, studentId } = studentData;
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    await sendEmailVerification(user);
    await setDoc(doc(db, "users", user.uid), {
      uid: user.uid,
      fullName: fullName,
      registerNumber: registerNumber,
      email: email,
      phone: mobile,
      department: department,
      cls: cls,
      studentId: studentId,
      role: 'student',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await firebaseServices.createNotification(user.uid, "Welcome! Your registration was successful.");
    return user;
  },

  registerTeacher: async (teacherData) => {
    const { email, password, fullName, teacherId, department, designation, phone } = teacherData;
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    await sendEmailVerification(user);
    await setDoc(doc(db, "teachers", user.uid), {
      uid: user.uid,
      fullName: fullName,
      teacherId: teacherId,
      email: email,
      phone: phone,
      department: department,
      designation: designation,
      role: 'teacher',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await firebaseServices.createNotification(user.uid, "Welcome! Your teacher registration was successful.");
    return user;
  },

  loginWithEmailAndPassword: async (email, password, role) => {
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
    const userDoc = await getDoc(doc(db, "users", uid));
    if (userDoc.exists()) return userDoc.data().role;
    const teacherDoc = await getDoc(doc(db, "teachers", uid));
    if (teacherDoc.exists()) return teacherDoc.data().role;
    return null;
  },

  getUserProfile: async (uid, role) => {
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    const userDoc = await getDoc(doc(db, collectionName, uid));
    return userDoc.exists() ? userDoc.data() : null;
  },

  updateUserProfile: async (uid, role, data) => {
    const collectionName = role === 'teacher' ? 'teachers' : 'users';
    await updateDoc(doc(db, collectionName, uid), { ...data, updatedAt: serverTimestamp() });
    await firebaseServices.createNotification(uid, "Your profile has been updated.");
  },

  updateUserEmail: async (newEmail) => {
    const user = auth.currentUser;
    await updateEmail(user, newEmail);
    await firebaseServices.createNotification(user.uid, "Your email has been updated.");
  },

  updateUserPassword: async (newPassword) => {
    const user = auth.currentUser;
    await updatePassword(user, newPassword);
    await firebaseServices.createNotification(user.uid, "Your password has been changed.");
  },

  addDocument: async (docData) => {
    const collectionName = getCollectionName(docData.category);
    await addDoc(collection(db, collectionName), { ...docData, createdAt: serverTimestamp() });
    await firebaseServices.createNotification(docData.studentUid, `A new document "${docData.title}" was added.`);
  },

  getDocuments: async (uid, category) => {
    const collectionName = getCollectionName(category);
    const q = query(collection(db, collectionName), where("studentUid", "==", uid));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  updateDocument: async (docId, category, data) => {
    const collectionName = getCollectionName(category);
    await updateDoc(doc(db, collectionName, docId), { ...data, updatedAt: serverTimestamp() });
  },

  deleteDocument: async (docId, category) => {
    const collectionName = getCollectionName(category);
    await deleteDoc(doc(db, collectionName, docId));
  },

  getNotifications: async (uid) => {
    const q = query(collection(db, "notifications"), where("uid", "==", uid));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  markNotificationAsRead: async (notificationId) => {
    await updateDoc(doc(db, "notifications", notificationId), { isRead: true });
  },

  deleteNotification: async (notificationId) => {
    await deleteDoc(doc(db, "notifications", notificationId));
  },

  searchStudents: async (searchParams) => {
    let q = query(collection(db, "users"));
    if (searchParams.registerNumber) q = query(q, where("registerNumber", "==", searchParams.registerNumber));
    if (searchParams.name) q = query(q, where("fullName", ">=", searchParams.name), where("fullName", "<=", searchParams.name + '\uf8ff'));
    if (searchParams.department) q = query(q, where("department", "==", searchParams.department));
    if (searchParams.cls) q = query(q, where("cls", "==", searchParams.cls));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  },

  getAllDocumentsForStudent: async (uid) => {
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

  getDashboardStats: async () => {
    const studentsSnapshot = await getCountFromServer(collection(db, 'users'));
    const totalStudents = studentsSnapshot.data().count;
    const categories = ['Online Certificates', 'Offline Certificates', 'Academic Certificates', 'Personal Documents'];
    let totalDocuments = 0;
    for (const category of categories) {
      const docsSnapshot = await getCountFromServer(collection(db, getCollectionName(category)));
      totalDocuments += docsSnapshot.data().count;
    }
    return { totalStudents, totalDocuments };
  },

  logout: async () => {
    await signOut(auth);
    localStorage.clear();
  },

  sendPasswordReset: async (email) => {
    await sendPasswordResetEmail(auth, email);
  },
};

window.firebaseServices = firebaseServices;
window.dispatchEvent(new CustomEvent('firebase-ready'));
