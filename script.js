// Estado global
let inventory = JSON.parse(localStorage.getItem('almoxarifado')) || [];
let charts = { qty: null, topRetirados: null, balanco: null };

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
  renderInventory();
  renderLog();
  renderCharts();
  checkLowStock();
  setupTabs();
  setupModals();
  setupForms();
  setupTableActions();
  setupExport();
});

// Persistência
function saveData() {
  localStorage.setItem('almoxarifado', JSON.stringify(inventory));
  renderInventory();
  renderLog();
  renderCharts();
  checkLowStock();
}

// Renderização da Tabela de Estoque
function renderInventory() {
  const tbody = document.getElementById('inventory-body');
  tbody.innerHTML = '';
  if (inventory.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted)">Nenhum item cadastrado. Clique em "+ Novo Item".</td></tr>';
    return;
  }
  inventory.forEach(item => {
    const isLow = item.quantity <= item.minQuantity;
    const tr = document.createElement('tr');
    if (isLow) tr.classList.add('low-stock');
    tr.innerHTML = `
      <td>${item.name}</td>
      <td>${item.category}</td>
      <td><strong>${item.shelf}</strong></td>
      <td>${item.quantity}</td>
      <td>${item.minQuantity}</td>
      <td class="actions">
        <button class="btn-sm btn-move" data-id="${item.id}">🔄 Mov.</button>
        <button class="btn-sm btn-edit" data-edit="${item.id}">✏️ Editar</button>
        <button class="btn-sm btn-del" data-del="${item.id}">🗑️ Excluir</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

// Renderização do Histórico
function renderLog() {
  const tbody = document.getElementById('log-body');
  tbody.innerHTML = '';
  const allLogs = [];
  inventory.forEach(item => {
    if (item.history) {
      item.history.forEach(log => allLogs.push({ ...log, itemName: item.name }));
    }
  });
  allLogs.sort((a, b) => new Date(b.date) - new Date(a.date));

  if (allLogs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:var(--text-muted)">Nenhuma movimentação registrada.</td></tr>';
    return;
  }

  allLogs.forEach(log => {
    const tr = document.createElement('tr');
    const typeLabel = log.type === 'saida' ? '🔴 Retirada' : '🟢 Entrada';
    const responsavel = log.responsavel || (log.type === 'saida' ? 'Não informado' : '-');
    tr.innerHTML = `
      <td>${new Date(log.date).toLocaleString('pt-BR')}</td>
      <td>${log.itemName}</td>
      <td>${typeLabel}</td>
      <td>${log.qty}</td>
      <td>${responsavel}</td>
      <td>${log.note || '-'}</td>
    `;
    tbody.appendChild(tr);
  });
}

// Estatísticas de movimentações
function getRetiradasStats() {
  const stats = {};
  inventory.forEach(item => {
    if (item.history) {
      const retiradas = item.history.filter(h => h.type === 'saida');
      const totalRetiradas = retiradas.reduce((sum, h) => sum + h.qty, 0);
      const totalEntradas = item.history.filter(h => h.type === 'entrada').reduce((sum, h) => sum + h.qty, 0);
      stats[item.id] = {
        name: item.name,
        totalRetiradas,
        totalEntradas,
        saldo: totalEntradas - totalRetiradas,
        qtdRetiradas: retiradas.length
      };
    } else {
      stats[item.id] = { name: item.name, totalRetiradas: 0, totalEntradas: 0, saldo: 0, qtdRetiradas: 0 };
    }
  });
  return stats;
}

// Gráficos (Números Inteiros)
function renderCharts() {
  const stats = getRetiradasStats();

  const ctxQty = document.getElementById('chart-quantities').getContext('2d');
  if (charts.qty) charts.qty.destroy();
  const labels = inventory.map(i => i.name);
  const data = inventory.map(i => Math.round(i.quantity));
  const colors = inventory.map(i => i.quantity <= i.minQuantity ? '#ef4444' : '#10b981');

  charts.qty = new Chart(ctxQty, {
    type: 'bar',
    data: { labels, datasets: [{ label: 'Estoque Atual', data, backgroundColor: colors, borderRadius: 4 }] },
    options: { responsive: true, scales: { y: { beginAtZero: true, ticks: { stepSize: 1, callback: v => Math.round(v) } } }, plugins: { tooltip: { callbacks: { label: ctx => `Estoque: ${Math.round(ctx.parsed.y)} un.` } } } }
  });

  const ctxTop = document.getElementById('chart-top-retirados').getContext('2d');
  if (charts.topRetirados) charts.topRetirados.destroy();
  const itemsRetirados = Object.values(stats).sort((a, b) => b.totalRetiradas - a.totalRetiradas).slice(0, 5);
  const topLabels = itemsRetirados.map(i => i.name);
  const topData = itemsRetirados.map(i => Math.round(i.totalRetiradas));

  charts.topRetirados = new Chart(ctxTop, {
    type: 'bar',
    data: { labels: topLabels, datasets: [{ label: 'Total Retirado', data: topData, backgroundColor: '#3b82f6', borderRadius: 4 }] },
    options: { indexAxis: 'y', responsive: true, scales: { x: { beginAtZero: true, ticks: { stepSize: 1, callback: v => Math.round(v) } } }, plugins: { tooltip: { callbacks: { label: ctx => `Retiradas: ${Math.round(ctx.parsed.x)} un.` } }, legend: { display: false } } }
  });

  const ctxBalanco = document.getElementById('chart-balanco').getContext('2d');
  if (charts.balanco) charts.balanco.destroy();
  const balancoLabels = inventory.map(i => i.name);
  const entradasData = inventory.map(i => Math.round(stats[i.id]?.totalEntradas || 0));
  const saidasData = inventory.map(i => Math.round(stats[i.id]?.totalRetiradas || 0));

  charts.balanco = new Chart(ctxBalanco, {
    type: 'bar',
    data: { labels: balancoLabels, datasets: [
      { label: 'Entradas', data: entradasData, backgroundColor: '#10b981', borderRadius: 4 },
      { label: 'Saídas', data: saidasData, backgroundColor: '#ef4444', borderRadius: 4 }
    ]},
    options: { responsive: true, scales: { y: { beginAtZero: true, ticks: { stepSize: 1, callback: v => Math.round(v) } } }, plugins: { tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${Math.round(ctx.parsed.y)} un.` } } } }
  });
}

// Alertas de Estoque Mínimo
function checkLowStock() {
  const container = document.getElementById('alert-container');
  container.innerHTML = '';
  const lowItems = inventory.filter(i => i.quantity <= i.minQuantity);
  if (lowItems.length === 0) return;
  lowItems.forEach(item => {
    const div = document.createElement('div');
    div.className = 'alert alert-danger';
    div.textContent = `⚠️ ${item.name} (${item.shelf}) atingiu o estoque mínimo (${item.minQuantity}). Restam: ${item.quantity}`;
    container.appendChild(div);
  });
}

// Abas
function setupTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');
      if (tab.dataset.tab === 'graficos') renderCharts();
    });
  });
}

// Modais
function setupModals() {
  document.querySelectorAll('.close').forEach(btn => {
    btn.addEventListener('click', () => document.querySelectorAll('.modal').forEach(m => m.style.display = 'none'));
  });
  window.addEventListener('click', e => { if (e.target.classList.contains('modal')) e.target.style.display = 'none'; });
}

// Formulários
function setupForms() {
  document.getElementById('item-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = document.getElementById('item-id').value || Date.now().toString();
    const newItem = {
      id, name: document.getElementById('item-name').value.trim(),
      category: document.getElementById('item-category').value.trim(),
      shelf: document.getElementById('item-shelf').value.trim(),
      quantity: parseInt(document.getElementById('item-qty').value),
      minQuantity: parseInt(document.getElementById('item-min').value), history: []
    };
    const exists = inventory.find(i => i.id === id);
    if (exists) { newItem.history = exists.history; Object.assign(exists, newItem); }
    else inventory.push(newItem);
    saveData();
    document.getElementById('item-modal').style.display = 'none';
    e.target.reset();
  });

  document.getElementById('move-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = document.getElementById('move-item-id').value;
    const type = document.getElementById('move-type').value;
    const qty = parseInt(document.getElementById('move-qty').value);
    const responsavel = document.getElementById('move-responsavel').value.trim();
    const note = document.getElementById('move-note').value.trim();
    const item = inventory.find(i => i.id === id);
    if (!item) return;
    if (type === 'saida' && qty > item.quantity) { alert('Quantidade insuficiente em estoque!'); return; }
    if (type === 'saida' && !responsavel) { alert('Por favor, informe o responsável pela retirada.'); return; }

    item.quantity += type === 'entrada' ? qty : -qty;
    item.history.push({ date: new Date().toISOString(), type, qty, note, responsavel: responsavel || '' });
    saveData();
    document.getElementById('move-modal').style.display = 'none';
    e.target.reset();
  });
}

// Ações da Tabela
function setupTableActions() {
  const tbody = document.getElementById('inventory-body');
  tbody.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const id = btn.dataset.del || btn.dataset.edit || btn.dataset.id;
    if (btn.dataset.del) {
      if (confirm('Deseja realmente excluir este item?')) { inventory = inventory.filter(i => i.id !== id); saveData(); }
    } else if (btn.dataset.edit) {
      const item = inventory.find(i => i.id === id);
      document.getElementById('item-id').value = item.id;
      document.getElementById('item-name').value = item.name;
      document.getElementById('item-category').value = item.category;
      document.getElementById('item-shelf').value = item.shelf;
      document.getElementById('item-qty').value = item.quantity;
      document.getElementById('item-min').value = item.minQuantity;
      document.getElementById('modal-title').textContent = 'Editar Item';
      document.getElementById('item-modal').style.display = 'flex';
    } else if (btn.dataset.id) {
      document.getElementById('move-item-id').value = id;
      document.getElementById('move-responsavel').value = '';
      document.getElementById('move-note').value = '';
      document.getElementById('move-qty').value = '';
      document.getElementById('move-modal').style.display = 'flex';
    }
  });

  document.getElementById('btn-add').addEventListener('click', () => {
    document.getElementById('item-form').reset();
    document.getElementById('item-id').value = '';
    document.getElementById('modal-title').textContent = 'Novo Item';
    document.getElementById('item-modal').style.display = 'flex';
  });
}

// Exportação para Excel com Filtro de Período
function setupExport() {
  if (typeof XLSX === 'undefined') {
    document.getElementById('btn-export').disabled = true;
    document.getElementById('btn-export').title = 'Biblioteca de exportação não carregada.';
    return;
  }

  document.getElementById('btn-export').addEventListener('click', () => {
    const startDate = document.getElementById('export-start').value;
    const endDate = document.getElementById('export-end').value;
    let start = startDate ? new Date(startDate + 'T00:00:00') : null;
    let end = endDate ? new Date(endDate + 'T23:59:59') : null;

    if (start && end && start > end) { alert('A data inicial não pode ser posterior à data final.'); return; }

    // 1. Estoque Atual (sempre completo)
    const estoqueData = inventory.map(i => ({
      "Item": i.name, "Categoria": i.category, "Prateleira": i.shelf,
      "Qtd. Atual": i.quantity, "Mínimo": i.minQuantity,
      "Status": i.quantity <= i.minQuantity ? "⚠️ Crítico" : "✅ Normal"
    }));

    // 2. Movimentações Filtradas
    const allLogs = [];
    inventory.forEach(item => {
      if (item.history) {
        item.history.forEach(log => {
          const logDate = new Date(log.date);
          if ((!start || logDate >= start) && (!end || logDate <= end)) {
            allLogs.push({ ...log, itemName: item.name, itemCat: item.category, itemShelf: item.shelf, itemQty: item.quantity });
          }
        });
      }
    });
    allLogs.sort((a, b) => new Date(b.date) - new Date(a.date));

    const movData = allLogs.map(log => ({
      "Data/Hora": new Date(log.date).toLocaleString('pt-BR'),
      "Item": log.itemName, "Tipo": log.type === 'saida' ? 'Retirada' : 'Entrada',
      "Quantidade": log.qty, "Responsável": log.responsavel || '-', "Observação": log.note || '-'
    }));

    // 3. Indicadores por Item (Agrupado para análise individual)
    const indicators = {};
    allLogs.forEach(log => {
      if (!indicators[log.itemName]) {
        indicators[log.itemName] = {
          "Item": log.itemName, "Categoria": log.itemCat, "Prateleira": log.itemShelf,
          "Total Entradas": 0, "Total Saídas": 0, "Qtd. Movimentações": 0, "Estoque Atual": log.itemQty
        };
      }
      if (log.type === 'entrada') indicators[log.itemName]["Total Entradas"] += log.qty;
      if (log.type === 'saida') indicators[log.itemName]["Total Saídas"] += log.qty;
      indicators[log.itemName]["Qtd. Movimentações"]++;
    });
    const indicData = Object.values(indicators).map(ind => ({
      ...ind, "Saldo no Período": ind["Total Entradas"] - ind["Total Saídas"]
    }));

    // Criar Workbook
    const wb = XLSX.utils.book_new();
    const wsEstoque = XLSX.utils.json_to_sheet(estoqueData);
    const wsMov = XLSX.utils.json_to_sheet(movData);
    const wsIndic = XLSX.utils.json_to_sheet(indicData);

    XLSX.utils.book_append_sheet(wb, wsEstoque, "Estoque Atual");
    XLSX.utils.book_append_sheet(wb, wsMov, "Movimentações");
    XLSX.utils.book_append_sheet(wb, wsIndic, "Indicadores por Item");

    // Larguras das colunas
    wsEstoque['!cols'] = [{wch:20},{wch:14},{wch:12},{wch:10},{wch:8},{wch:10}];
    wsMov['!cols'] = [{wch:18},{wch:20},{wch:10},{wch:10},{wch:16},{wch:25}];
    wsIndic['!cols'] = [{wch:20},{wch:14},{wch:12},{wch:12},{wch:10},{wch:12},{wch:10}];

    const dateStr = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    const periodStr = startDate && endDate ? `_${startDate}_${endDate}` : '_Completo';
    XLSX.writeFile(wb, `Almoxarifado_${dateStr}${periodStr}.xlsx`);
  });
}