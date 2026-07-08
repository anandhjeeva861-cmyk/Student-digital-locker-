(function(){
  const role = localStorage.getItem('sl_role') || 'student';
  const user = JSON.parse(localStorage.getItem('sl_user') || '{}');
  document.querySelectorAll('[data-user-name]').forEach(el => { el.textContent = user.name || (role === 'teacher' ? 'Professor' : 'Student'); });

  async function refreshDashboard(){
    const docs = JSON.parse(localStorage.getItem('sl_docs') || '[]');
    let stats = { totalDocuments: docs.length, onlineCount: 0, offlineCount: 0, academicCount: 0 };
    if(window.firebaseServices?.getDashboardStats){
      try {
        const profile = JSON.parse(localStorage.getItem('sl_profile') || '{}');
        const data = await window.firebaseServices.getDashboardStats(profile.studentId || user.uid || '');
        stats = {
          totalDocuments: data.totalDocuments || docs.length,
          onlineCount: data.onlineCount || 0,
          offlineCount: data.offlineCount || 0,
          academicCount: data.academicCount || 0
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

    if(document.querySelector('.dashboard-grid')) {
      const verified = JSON.parse(localStorage.getItem('sl_students') || '[]').filter(s => s.verified).length;
      document.querySelector('.dashboard-grid').innerHTML = `
        <div class="sl-card">
          <div class="d-flex justify-content-between align-items-start mb-3">
            <div>
              <div class="badge-info">System snapshot</div>
              <h4 class="mt-2 mb-0">Your digital records</h4>
            </div>
            <div class="sl-icon-circle"><i class="fas fa-chart-line"></i></div>
          </div>
          <div class="progress-list">
            <div class="item">
              <div class="d-flex justify-content-between"><span>Documents stored</span><strong>${stats.totalDocuments}</strong></div>
              <div class="bar"><span style="width:${Math.min(100, stats.totalDocuments * 10)}%"></span></div>
            </div>
            <div class="item">
              <div class="d-flex justify-content-between"><span>Verified students</span><strong>${verified}</strong></div>
              <div class="bar"><span style="width:${Math.min(100, verified * 8)}%"></span></div>
            </div>
          </div>
        </div>
        <div class="sl-card">
          <div class="badge-info">Quick insights</div>
          <div class="metric-card mt-3">
            <div><h4>Storage</h4><div class="value">${stats.totalDocuments + 4}</div></div>
            <div class="sl-icon-circle"><i class="fas fa-box-open"></i></div>
          </div>
          <div class="metric-card mt-2">
            <div><h4>Pending reviews</h4><div class="value">${JSON.parse(localStorage.getItem('sl_students') || '[]').filter(s => !s.verified).length}</div></div>
            <div class="sl-icon-circle"><i class="fas fa-clock"></i></div>
          </div>
        </div>
      `;
    }
  }

  window.waitForFirebase(refreshDashboard);
})();
