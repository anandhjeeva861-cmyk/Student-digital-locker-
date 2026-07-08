import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail, updatePassword, updateEmail, sendEmailVerification } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, collection, doc, setDoc, getDoc, getDocs, query, where, orderBy, limit, deleteDoc, updateDoc, serverTimestamp, writeBatch } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js';

const firebaseConfig = window.__FIREBASE_CONFIG__ || {
  apiKey: 'REPLACE_WITH_API_KEY',
  authDomain: 'REPLACE_WITH_AUTH_DOMAIN',
  projectId: 'REPLACE_WITH_PROJECT_ID',
  storageBucket: 'REPLACE_WITH_STORAGE_BUCKET',
  messagingSenderId: 'REPLACE_WITH_MESSAGING_SENDER_ID',
  appId: 'REPLACE_WITH_APP_ID'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const isConfigured = !Object.values(firebaseConfig).some(value => String(value).includes('REPLACE_WITH_'));

const toDisplayName = (value) => value ? String(value) : 'Student';
const notify = (message, type='info') => {
  if (window.slToast) window.slToast(message, type);
  else console.info(message);
};

const createUserProfile = (user, role = 'Student', extra = {}) => ({
  uid: user.uid,
  name: extra.name || user.displayName || user.email?.split('@')[0] || 'Student',
  registerNumber: extra.registerNumber || '',
  email: user.email || extra.email || '',
  phone: extra.phone || '',
  department: extra.department || '',
  year: extra.year || '',
  section: extra.section || '',
  role,
  profileImage: extra.profileImage || '',
  verified: Boolean(extra.verified),
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp()
});

const saveUserDoc = async (user, role = 'Student', extra = {}) => {
  const profile = createUserProfile(user, role, extra);
  await setDoc(doc(db, 'users', user.uid), profile, { merge: true });
  return profile;
};

const buildDocumentRecord = (studentId, category, title, fileName, fileURL, fileSize, extra = {}) => ({
  id: `${Date.now()}-${studentId}`,
  studentId,
  title,
  category,
  fileURL,
  fileName,
  fileSize,
  uploadDate: new Date().toISOString(),
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra
});

const uploadFileToStorage = async (path, file) => {
  if (file.size > 10 * 1024 * 1024) throw new Error('File must be 10MB or smaller.');
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
  if (!allowedTypes.includes(file.type)) throw new Error('Only PDF, JPG, JPEG and PNG files are allowed.');
  const storageRef = ref(storage, `${path}/${Date.now()}-${file.name.replace(/\s+/g, '-')}`);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
};

const getCurrentUserProfile = async () => {
  const user = auth.currentUser;
  if (!user) return null;
  const snap = await getDoc(doc(db, 'users', user.uid));
  return snap.exists() ? snap.data() : null;
};

const syncLocalAuthState = async (role) => {
  const user = auth.currentUser;
  if (!user) {
    localStorage.setItem('sl_authenticated', 'false');
    localStorage.setItem('sl_role', 'student');
    localStorage.removeItem('sl_user');
    localStorage.removeItem('sl_profile');
    return null;
  }
  const profile = await getCurrentUserProfile();
  const userData = {
    uid: user.uid,
    name: profile?.name || user.displayName || user.email?.split('@')[0] || 'Student',
    email: user.email,
    role: profile?.role || role || 'Student'
  };
  localStorage.setItem('sl_authenticated', 'true');
  localStorage.setItem('sl_role', userData.role === 'Admin' ? 'teacher' : 'student');
  localStorage.setItem('sl_user', JSON.stringify(userData));
  localStorage.setItem('sl_profile', JSON.stringify(profile || userData));
  return profile;
};

const registerStudent = async ({ email, password, fullName, registerNumber, department, cls, phone, studentId, role = 'Student' }) => {
  if (!isConfigured) throw new Error('Firebase is not configured yet. Please update the configuration values.');
  const allowedDepartments = ['Physics', 'Chemistry', 'Mathematics', 'Computer Science', 'Biotechnology', 'Botany', 'Zoology'];
  if (!allowedDepartments.includes(department)) throw new Error('Please choose a valid science department.');
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  const profile = await saveUserDoc(credential.user, role, {
    name: fullName,
    registerNumber,
    email,
    phone,
    department,
    year: cls,
    section: '',
    profileImage: '',
    verified: role === 'Student' ? false : true,
    studentId
  });
  await sendEmailVerification(credential.user);
  await syncLocalAuthState(role);
  return { user: credential.user, profile };
};

const loginWithEmailAndPassword = async (email, password, expectedRole = 'student') => {
  if (!isConfigured) throw new Error('Firebase is not configured yet. Please update the configuration values.');
  const credential = await signInWithEmailAndPassword(auth, email, password);
  const profile = await getCurrentUserProfile();
  const role = profile?.role || 'Student';
  const normalizedRole = role === 'Admin' ? 'teacher' : 'student';
  if (expectedRole === 'teacher' && normalizedRole !== 'teacher') throw new Error('This account is not an administrator account.');
  if (expectedRole === 'student' && normalizedRole !== 'student') throw new Error('This account is not a student account.');
  await syncLocalAuthState(role);
  return { user: credential.user, profile };
};

const logoutUser = async () => {
  await signOut(auth);
  localStorage.setItem('sl_authenticated', 'false');
  localStorage.setItem('sl_role', 'student');
  localStorage.removeItem('sl_user');
  localStorage.removeItem('sl_profile');
};

const forgotPassword = async (email) => {
  await sendPasswordResetEmail(auth, email);
};

const changePassword = async (newPassword) => {
  if (!auth.currentUser) throw new Error('No active user found.');
  await updatePassword(auth.currentUser, newPassword);
};

const changeEmail = async (newEmail) => {
  if (!auth.currentUser) throw new Error('No active user found.');
  await updateEmail(auth.currentUser, newEmail);
  await updateDoc(doc(db, 'users', auth.currentUser.uid), { email: newEmail, updatedAt: serverTimestamp() });
};

const updateProfile = async (payload) => {
  const user = auth.currentUser;
  if (!user) throw new Error('No active user found.');
  const updatePayload = { ...payload, updatedAt: serverTimestamp() };
  await updateDoc(doc(db, 'users', user.uid), updatePayload);
  await syncLocalAuthState();
  return updatePayload;
};

const uploadProfileImage = async (file) => {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('No active user found.');
  const url = await uploadFileToStorage(`profile-images/${currentUser.uid}`, file);
  await updateDoc(doc(db, 'users', currentUser.uid), { profileImage: url, updatedAt: serverTimestamp() });
  await syncLocalAuthState();
  return url;
};

const removeProfileImage = async () => {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('No active user found.');
  await updateDoc(doc(db, 'users', currentUser.uid), { profileImage: '', updatedAt: serverTimestamp() });
  await syncLocalAuthState();
};

const uploadDocument = async ({ category, title, file, studentId, organizer = '', event = '', description = '', provider = '' }) => {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('No active user found.');
  const normalizedStudentId = studentId || currentUser.uid;
  const uploadPath = category === 'online' ? 'online-certificates' : category === 'offline' ? 'offline-certificates' : 'academic-documents';
  const fileURL = await uploadFileToStorage(`${uploadPath}/${normalizedStudentId}`, file);
  const record = buildDocumentRecord(normalizedStudentId, category, title, file.name, fileURL, file.size, { description, organizer, event, provider });
  const collectionName = category === 'online' ? 'onlineCertificates' : category === 'offline' ? 'offlineCertificates' : 'academicDocuments';
  await setDoc(doc(db, collectionName, record.id), record, { merge: true });
  await setDoc(doc(db, 'documents', record.id), record, { merge: true });
  await setDoc(doc(db, 'notifications', `${record.id}-${Date.now()}`), {
    id: `${record.id}-${Date.now()}`,
    studentId: normalizedStudentId,
    title: 'New Certificate Uploaded',
    message: `${title} was uploaded successfully.`,
    read: false,
    createdAt: serverTimestamp()
  }, { merge: true });
  return record;
};

const listDocuments = async (studentId, category) => {
  const collectionName = category === 'online' ? 'onlineCertificates' : category === 'offline' ? 'offlineCertificates' : 'academicDocuments';
  const q = query(collection(db, collectionName), where('studentId', '==', studentId), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(docSnapshot => ({ id: docSnapshot.id, ...docSnapshot.data() }));
};

const deleteDocument = async (docId, category) => {
  const collectionName = category === 'online' ? 'onlineCertificates' : category === 'offline' ? 'offlineCertificates' : 'academicDocuments';
  const snap = await getDoc(doc(db, collectionName, docId));
  if (snap.exists()) {
    const data = snap.data();
    if (data.fileURL) {
      try {
        const storageRef = ref(storage, data.fileURL.replace(/.*\/o\//, '').split('?')[0]);
        await deleteObject(storageRef);
      } catch (error) {
        console.warn('Storage cleanup skipped', error);
      }
    }
    await deleteDoc(doc(db, collectionName, docId));
    await deleteDoc(doc(db, 'documents', docId));
  }
};

const getDashboardStats = async (studentId) => {
  const docs = await getDocs(query(collection(db, 'documents'), where('studentId', '==', studentId)));
  const onlineSnapshot = await getDocs(query(collection(db, 'onlineCertificates'), where('studentId', '==', studentId)));
  const offlineSnapshot = await getDocs(query(collection(db, 'offlineCertificates'), where('studentId', '==', studentId)));
  const academicSnapshot = await getDocs(query(collection(db, 'academicDocuments'), where('studentId', '==', studentId)));
  const recent = docs.docs.slice(0, 5).map(item => ({ id: item.id, ...item.data() }));
  return {
    totalDocuments: docs.size,
    totalCertificates: onlineSnapshot.size + offlineSnapshot.size,
    onlineCount: onlineSnapshot.size,
    offlineCount: offlineSnapshot.size,
    academicCount: academicSnapshot.size,
    recentUploads: recent,
    profileCompletion: 72
  };
};

const getNotifications = async (studentId) => {
  const q = query(collection(db, 'notifications'), where('studentId', '==', studentId), orderBy('createdAt', 'desc'));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
};

const markNotificationRead = async (notificationId) => {
  await updateDoc(doc(db, 'notifications', notificationId), { read: true, updatedAt: serverTimestamp() });
};

const deleteNotification = async (notificationId) => {
  await deleteDoc(doc(db, 'notifications', notificationId));
};

const addStudentFromAdmin = async (payload) => {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in as an administrator.');
  const profile = await registerStudent({ ...payload, role: 'Student' });
  return profile;
};

const verifyStudent = async (userId, verified) => {
  await updateDoc(doc(db, 'users', userId), { verified, updatedAt: serverTimestamp() });
};

const searchStudents = async (queryText) => {
  const q = query(collection(db, 'users'), where('role', '==', 'Student'));
  const snapshot = await getDocs(q);
  const students = snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
  if (!queryText) return students;
  const lower = queryText.toLowerCase();
  return students.filter((student) => [student.name, student.registerNumber, student.department, student.email].join(' ').toLowerCase().includes(lower));
};

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    localStorage.setItem('sl_authenticated', 'false');
    localStorage.setItem('sl_role', 'student');
    return;
  }
  await syncLocalAuthState();
});

window.firebaseServices = {
  isConfigured,
  auth,
  db,
  storage,
  notify,
  createUserProfile,
  getCurrentUserProfile,
  syncLocalAuthState,
  registerStudent,
  loginWithEmailAndPassword,
  logoutUser,
  forgotPassword,
  changePassword,
  changeEmail,
  updateProfile,
  uploadProfileImage,
  removeProfileImage,
  uploadDocument,
  listDocuments,
  deleteDocument,
  getDashboardStats,
  getNotifications,
  markNotificationRead,
  deleteNotification,
  addStudentFromAdmin,
  verifyStudent,
  searchStudents
};

window.dispatchEvent(new Event('firebase-ready'));
