function renderDocPage(category, defaults){
  const grid = document.getElementById('docGrid');
  const docs = JSON.parse(localStorage.getItem('sl_docs') || '[]').filter(d => d.category === category);
  const cards = docs.length ? docs.map(d => `
    <div class="sl-card">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div>
          <div class="badge-info">${category.replace('-', ' ')}</div>
          <h5 class="mt-2 mb-1">${d.title}</h5>
          <div class="text-muted small">${new Date(d.createdAt).toLocaleDateString()}</div>
        </div>
        <div class="sl-icon-circle"><i class="fas fa-file-alt"></i></div>
      </div>
      <div class="mt-3 d-flex gap-2 flex-wrap">
        <button class="btn btn-sm btn-outline-primary" onclick="previewDoc(${d.id})"><i class="fas fa-eye me-1"></i>Preview</button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteDoc(${d.id}); renderDocPage('${category}', ${JSON.stringify(defaults)});"><i class="fas fa-trash me-1"></i>Delete</button>
      </div>
    </div>`).join('') : `<div class="sl-card empty-state"><i class="fas fa-folder-open fa-2x mb-2"></i><h5>No ${category} documents yet</h5><p class="mb-3">Add a new document to keep your records organized.</p><a href="upload-document.html?cat=${category}" class="btn btn-primary">Add document</a></div>`;
  grid.innerHTML = cards;
}

function previewDoc(id){
  const docs = JSON.parse(localStorage.getItem('sl_docs') || '[]');
  const doc = docs.find(d => d.id === id);
  if(!doc) return;
  const modal = new bootstrap.Modal(document.getElementById('previewModal'));
  document.getElementById('previewTitle').textContent = doc.title;
  document.getElementById('previewBody').innerHTML = doc.type?.startsWith('image/') ? `<img src="${doc.dataUrl}" class="img-fluid rounded">` : `<iframe src="${doc.dataUrl}" style="width:100%;height:70vh;border:0"></iframe>`;
  modal.show();
}
