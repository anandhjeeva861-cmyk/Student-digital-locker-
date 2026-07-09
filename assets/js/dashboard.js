(function(){
  const role = localStorage.getItem('sl_role') || 'student';
  const user = JSON.parse(localStorage.getItem('sl_user') || '{}');
  document.querySelectorAll('[data-user-name]').forEach(el => { el.textContent = user.name || (role === 'teacher' ? 'Professor' : 'Student'); });

  async function refreshDashboard(){
    const docs = JSON.parse(localStorage.getItem('sl_docs') || '[]');
    let stats = { totalDocuments: docs.length, onlineCount: 0, offlineCount: 0, academicCount: 0 };
    if(window.firebaseServices?.getDashboardStats){
      try {
        const authUser = await window.firebaseServices.waitForAuthUser?.();
        let activeRole = role;
        if (authUser) {
          const actualRole = await window.firebaseServices.getUserRole(authUser.uid);
          activeRole = actualRole || role;
          const profile = await window.firebaseServices.getUserProfile(authUser.uid, actualRole || role);
          const fullName = profile?.fullName || (role === 'teacher' ? 'Teacher' : 'Student');
          document.querySelectorAll('[data-user-name]').forEach(el => { el.textContent = fullName; });
          document.querySelectorAll('[data-welcome-name]').forEach(el => { el.textContent = fullName; });
          const topbarWelcome = document.querySelector('[data-topbar-welcome]');
          if (topbarWelcome) topbarWelcome.textContent = `Welcome, ${fullName}`;
          localStorage.setItem('sl_user', JSON.stringify({ uid: authUser.uid, name: fullName, email: profile?.email || '', role: actualRole || role }));
          localStorage.setItem('sl_profile', JSON.stringify({ uid: authUser.uid, ...(profile || {}) }));
        }
        const data = activeRole === 'teacher'
          ? await window.firebaseServices.getTeacherDashboardStats()
          : await window.firebaseServices.getDashboardStats();
        // Maintain backward compatibility with both shapes:
        // 1) Old service: { totalStudents, totalDocuments }
        // 2) Updated service: { totalStudents, totalDocuments, onlineCount, offlineCount, academicCount }
        stats = {
          totalDocuments: data.totalDocuments || docs.length,
          onlineCount: data.onlineCount ?? 0,
          offlineCount: data.offlineCount ?? 0,
          academicCount: data.academicCount ?? 0,
          totalStudents: data.totalStudents ?? 0,
          totalTeachers: data.totalTeachers ?? 0
        };
      } catch (error) {
        console.warn('Dashboard stats fallback', error);
      }
    }

    document.querySelectorAll('[data-doc-count]').forEach(el => {
      const cat = el.getAttribute('data-doc-count');
      let count = 0;
      if(cat === 'online') count = stats.onlineCount;
      else if(cat === 'offline') count = stats.offlineCount;
      else if(cat === 'academic') count = stats.academicCount;
      else count = stats.totalDocuments;
      el.textContent = `${count} ${count === 1 ? 'document' : 'documents'}`;
    });

    const summaryDocs = document.getElementById('summaryDocs');
    if (summaryDocs) summaryDocs.textContent = stats.totalDocuments || 0;
    const totalDocuments = document.getElementById('totalDocuments');
    if (totalDocuments) totalDocuments.textContent = stats.totalDocuments || 0;

    const totalStudents = document.getElementById('totalStudents');
    if (totalStudents) totalStudents.textContent = stats.totalStudents ?? 0;
    const totalTeachers = document.getElementById('totalTeachers');
    if (totalTeachers) totalTeachers.textContent = stats.totalTeachers ?? 0;
  }

  window.waitForFirebase(refreshDashboard);
})();
