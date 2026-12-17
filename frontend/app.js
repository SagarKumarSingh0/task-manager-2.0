const API = 'https://taskflow-backend-yk00.onrender.com/api';
const SOCKET_URL = 'https://taskflow-backend-yk00.onrender.com';

let TEAM_ID = localStorage.getItem('activeTeamId') || null;
let TEAM_NAME = localStorage.getItem('activeTeamName') || 'Alpha Team';

let token = localStorage.getItem('token');
let currentUser = JSON.parse(localStorage.getItem('user') || 'null');
let socket = null;
let tasks = [];
let teamMembers = [];
let activityLog = [];
let notifications = JSON.parse(localStorage.getItem('tf_notifications') || '[]');
let searchQuery = '';
let boardPriorityFilter = 'all';
let boardSort = 'newest';
let editingTaskId = null;

let prefs = JSON.parse(localStorage.getItem('tf_prefs') || '{"sound":true,"compact":false}');
let avatarSeedOffset = Number(localStorage.getItem('tf_avatar_seed') || 0);

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

function getUserAvatarUrl(name, seedExtra = 0) {
  const seed = `${name || 'User'}${seedExtra ? '-' + seedExtra : ''}`;
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(seed)}`;
}

/* ============ TOAST ============ */
function toast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateX(120%)';
    t.style.transition = '.28s ease';
    setTimeout(() => t.remove(), 280);
  }, 3200);
}

/* ============ THEME MANAGEMENT ============ */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  const iconName = theme === 'dark' ? 'sun' : 'moon';
  ['themeToggle', 'authThemeToggle'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.innerHTML = `<i data-lucide="${iconName}"></i>`;
  });
  const setLightBtn = document.getElementById('setLightBtn');
  const setDarkBtn = document.getElementById('setDarkBtn');
  if (setLightBtn) setLightBtn.classList.toggle('active', theme === 'light');
  if (setDarkBtn) setDarkBtn.classList.toggle('active', theme === 'dark');
  refreshIcons();
  if (document.getElementById('tab-analytics')?.classList.contains('active')) {
    drawCharts();
  }
}

const savedTheme = localStorage.getItem('theme') || 'light';
applyTheme(savedTheme);

document.getElementById('themeToggle').onclick = () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
};
document.getElementById('authThemeToggle').onclick = () => {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
};
document.getElementById('setLightBtn').onclick = () => applyTheme('light');
document.getElementById('setDarkBtn').onclick = () => applyTheme('dark');

/* ============ NOTIFICATIONS CENTER ============ */
function pushNotification(text, type = 'activity') {
  notifications.unshift({
    id: Date.now() + Math.random(),
    text,
    type,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    unread: true
  });
  if (notifications.length > 30) notifications.pop();
  localStorage.setItem('tf_notifications', JSON.stringify(notifications));
  renderNotifications();
}

function renderNotifications() {
  const list = document.getElementById('notifList');
  const badge = document.getElementById('notifBadge');
  if (!list || !badge) return;
  const unreadCount = notifications.filter(n => n.unread).length;
  badge.textContent = unreadCount;
  badge.style.display = unreadCount > 0 ? 'flex' : 'none';

  if (!notifications.length) {
    list.innerHTML = `<div class="notif-empty">No notifications yet. Activity from your workspace will appear here.</div>`;
    return;
  }
  list.innerHTML = notifications.map(n => `
    <div class="notif-item ${n.unread ? 'unread' : ''}" onclick="markNotifRead(${n.id})">
      <span class="notif-dot"></span>
      <div style="flex:1">
        <div style="color:var(--text);font-weight:500">${escapeHtml(n.text)}</div>
        <div class="muted" style="font-size:11px;margin-top:2px">${escapeHtml(n.time)}</div>
      </div>
    </div>
  `).join('');
}

window.markNotifRead = (id) => {
  notifications = notifications.map(n => n.id === id ? { ...n, unread: false } : n);
  localStorage.setItem('tf_notifications', JSON.stringify(notifications));
  renderNotifications();
};

document.getElementById('markAllReadBtn').onclick = () => {
  notifications = notifications.map(n => ({ ...n, unread: false }));
  localStorage.setItem('tf_notifications', JSON.stringify(notifications));
  renderNotifications();
};

document.getElementById('clearNotifBtn').onclick = () => {
  notifications = [];
  localStorage.setItem('tf_notifications', JSON.stringify(notifications));
  renderNotifications();
};

/* ============ DROPDOWNS ============ */
window.closeAllDropdowns = () => {
  document.querySelectorAll('.dropdown-panel').forEach(d => d.classList.remove('active'));
};

document.getElementById('notifToggleBtn').onclick = (e) => {
  e.stopPropagation();
  const panel = document.getElementById('notifDropdown');
  const isOpen = panel.classList.contains('active');
  closeAllDropdowns();
  if (!isOpen) panel.classList.add('active');
};

document.getElementById('profileMenuBtn').onclick = (e) => {
  e.stopPropagation();
  const panel = document.getElementById('profileDropdown');
  const isOpen = panel.classList.contains('active');
  closeAllDropdowns();
  if (!isOpen) panel.classList.add('active');
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('.dropdown-wrap')) closeAllDropdowns();
});

/* ============ SIDEBAR & NAVIGATION ============ */
const sidebar = document.getElementById('sidebar');
const sidebarBackdrop = document.getElementById('sidebarBackdrop');

document.getElementById('sidebarCollapseBtn').onclick = () => {
  sidebar.classList.toggle('collapsed');
};
document.getElementById('mobileMenuBtn').onclick = () => {
  sidebar.classList.add('mobile-open');
  sidebarBackdrop.classList.add('active');
};
document.getElementById('sidebarCloseMobileBtn').onclick = () => {
  sidebar.classList.remove('mobile-open');
  sidebarBackdrop.classList.remove('active');
};
sidebarBackdrop.onclick = () => {
  sidebar.classList.remove('mobile-open');
  sidebarBackdrop.classList.remove('active');
};

const TAB_META = {
  dashboard: ['Dashboard', 'Workspace overview & real-time metrics'],
  mytasks: ['My Tasks', 'Structured list view & status tracking'],
  board: ['Kanban Board', 'Drag & drop tasks across workflow stages'],
  analytics: ['Analytics', 'Live charts & team performance insights'],
  team: ['Team Members', 'Workspace roster, roles & workload'],
  chat: ['Team Chat', 'Real-time workspace messaging'],
  ai: ['AI Assistant', 'Smart productivity & sprint planning copilot'],
  contact: ['Contact Support', 'Reach out to our team or browse help'],
  settings: ['Settings', 'Manage profile, appearance & preferences']
};

window.switchTab = function(tab) {
  document.querySelectorAll('.nav-btn, .bn-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab)
  );
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`tab-${tab}`);
  if (target) target.classList.add('active');

  const meta = TAB_META[tab] || ['TaskFlow PRO', 'Workspace'];
  document.getElementById('topbarPageTitle').textContent = meta[0];
  document.getElementById('topbarBreadcrumb').textContent = meta[1];

  sidebar.classList.remove('mobile-open');
  sidebarBackdrop.classList.remove('active');

  if (tab === 'chat') {
    const unreadBadge = document.getElementById('navUnreadChat');
    if (unreadBadge) { unreadBadge.textContent = '0'; unreadBadge.style.display = 'none'; }
  }
  if (tab === 'analytics') setTimeout(drawCharts, 40);
  if (tab === 'dashboard') renderDashboard();
  if (tab === 'mytasks') renderMyTasks();
  if (tab === 'admin') loadAdminPanel();
  refreshIcons();
};

document.querySelectorAll('.nav-btn, .bn-btn').forEach(btn => {
  btn.onclick = () => switchTab(btn.dataset.tab);
});

/* ============ TEAM MODAL & ACTIONS ============ */
window.openTeamModal = () => document.getElementById('teamModal').classList.add('active');
window.closeTeamModal = () => document.getElementById('teamModal').classList.remove('active');

window.createTeam = async () => {
  const name = document.getElementById('newTeamName').value.trim();
  if (!name) return toast('Team name required', 'error');
  try {
    const res = await fetch(`${API}/team/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ name })
    });
    const data = await res.json();
    if (res.ok) {
      switchTeam(data.teamId, data.name);
    } else {
      toast(data.error || 'Failed to create team', 'error');
    }
  } catch {
    toast('Network error while creating team', 'error');
  }
};

window.joinTeam = async () => {
  const teamId = document.getElementById('joinTeamId').value.trim().toUpperCase();
  if (!teamId) return toast('Team ID required', 'error');
  try {
    const res = await fetch(`${API}/team/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ teamId })
    });
    const data = await res.json();
    if (res.ok) {
      switchTeam(data.team.teamId, data.team.name);
    } else {
      toast(data.error || 'Invalid Team ID', 'error');
    }
  } catch {
    toast('Network error while joining team', 'error');
  }
};

function switchTeam(id, name) {
  localStorage.setItem('activeTeamId', id);
  localStorage.setItem('activeTeamName', name);
  location.reload();
}

function copyTeamIdToClipboard() {
  if (!TEAM_ID) return toast('No active Team ID to copy', 'error');
  navigator.clipboard?.writeText(TEAM_ID);
  toast(`Copied Team ID: ${TEAM_ID}`, 'success');
}
document.getElementById('copyTeamIdBtn').onclick = copyTeamIdToClipboard;
document.getElementById('copyTeamInviteBtn').onclick = copyTeamIdToClipboard;

/* ============ AUTHENTICATION ============ */
const authScreen = document.getElementById('authScreen');
const appScreen = document.getElementById('appScreen');
const authForm = document.getElementById('authForm');
const authError = document.getElementById('authError');
let mode = 'login';

document.getElementById('tabLogin').onclick = () => setMode('login');
document.getElementById('tabRegister').onclick = () => setMode('register');
document.getElementById('authSwitchLink').onclick = () => setMode(mode === 'login' ? 'register' : 'login');

document.getElementById('forgotPassBtn').onclick = async () => {
  const emailVal = document.getElementById('emailField').value.trim();
  if (!emailVal) return toast('Please enter your email address first.', 'error');
  
  toast('Sending OTP...', 'info');
  try {
    const res = await fetch(`${API}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailVal })
    });
    const data = await res.json();
    if (res.ok) {
      toast(data.message || 'OTP sent! Check your email.', 'success');
      authError.textContent = '';
      
      // 👇 Modal kholo OTP daalne ke liye
      document.getElementById('resetEmail').value = emailVal;
      document.getElementById('resetModal').classList.add('active');
    } else {
      toast(data.error || 'Failed to send OTP', 'error');
    }
  } catch (err) {
    toast('Network error. Try again.', 'error');
  }
};

document.querySelectorAll('.pass-toggle').forEach(btn => {
  btn.onclick = () => {
    const target = document.getElementById(btn.dataset.target);
    if (!target) return;
    const isPass = target.type === 'password';
    target.type = isPass ? 'text' : 'password';
    btn.innerHTML = `<i data-lucide="${isPass ? 'eye-off' : 'eye'}"></i>`;
    refreshIcons();
  };
});

function setMode(m) {
  mode = m;
  authError.textContent = '';
  document.getElementById('tabLogin').classList.toggle('active', m === 'login');
  document.getElementById('tabRegister').classList.toggle('active', m === 'register');
  document.getElementById('nameGroup').style.display = m === 'register' ? 'flex' : 'none';
  document.getElementById('confirmPassGroup').style.display = m === 'register' ? 'flex' : 'none';
  document.getElementById('passStrengthWrap').style.display = m === 'register' ? 'block' : 'none';
  document.getElementById('loginExtras').style.display = m === 'login' ? 'flex' : 'none';
  document.getElementById('authHeading').textContent = m === 'login' ? 'Welcome back' : 'Create your workspace';
  document.getElementById('authSubheading').textContent = m === 'login'
    ? 'Sign in to your TaskFlow PRO workspace'
    : 'Start organizing projects with your team in seconds';
  document.getElementById('authBtnText').textContent = m === 'login' ? 'Login' : 'Create Account';
  document.getElementById('authSwitchPrompt').textContent = m === 'login'
    ? "Don't have an account?"
    : 'Already have an account?';
  document.getElementById('authSwitchLink').textContent = m === 'login' ? 'Create an account' : 'Sign in';
  refreshIcons();
}

document.getElementById('passField').oninput = (e) => {
  const bar = document.getElementById('passStrength');
  const lbl = document.getElementById('passStrengthText');
  const p = e.target.value;
  let score = 0;
  if (p.length >= 6) score++;
  if (p.length >= 10) score++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) score++;
  if (/\d/.test(p)) score++;
  if (/[^A-Za-z0-9]/.test(p)) score++;
  const level = score >= 4 ? 'strong' : score >= 2 ? 'medium' : p ? 'weak' : '';
  bar.className = 'pass-strength ' + level;
  lbl.textContent = level ? `Password strength: ${level.toUpperCase()}` : '';
};

authForm.onsubmit = async (e) => {
  e.preventDefault();
  authError.textContent = '';
  const email = document.getElementById('emailField').value.trim();
  const password = document.getElementById('passField').value;
  const body = { email, password };

  if (mode === 'register') {
    const name = document.getElementById('nameField').value.trim();
    const confirm = document.getElementById('confirmPassField').value;
    if (!name) { authError.textContent = 'Please enter your full name.'; return; }
    if (password !== confirm) { authError.textContent = 'Passwords do not match.'; return; }
    body.name = name;
  }

  try {
    const res = await fetch(`${API}/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Authentication failed');
    token = data.token;
    currentUser = data.user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(currentUser));
    toast(`Welcome, ${currentUser.name}!`, 'success');
    startApp();
  } catch (err) {
    authError.textContent = err.message;
  }
};

function handleLogout() {
  if (socket) socket.disconnect();
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('activeTeamId');
  localStorage.removeItem('activeTeamName');
  location.reload();
}
document.getElementById('logoutBtn').onclick = handleLogout;
document.getElementById('dropdownLogoutBtn').onclick = handleLogout;

/* ============ INIT APP ============ */
function updateUserUI() {
  if (!currentUser) return;
  const av = getUserAvatarUrl(currentUser.name, avatarSeedOffset);
  document.getElementById('userBadge').innerHTML = `
    <img src="${av}" alt="" />
    <div class="user-info-text">
      <strong>${escapeHtml(currentUser.name)}</strong>
      <span>${escapeHtml(TEAM_NAME)}</span>
    </div>`;
  document.getElementById('topbarAvatar').src = av;
  document.getElementById('dropdownUserName').textContent = currentUser.name;
  document.getElementById('dropdownUserEmail').textContent = currentUser.email || 'Workspace Member';

  document.getElementById('settingsAvatarPreview').src = av;
  document.getElementById('settingsDisplayName').textContent = currentUser.name;
  document.getElementById('settingsDisplayEmail').textContent = currentUser.email || '';
  document.getElementById('settingsNameInput').value = currentUser.name || '';
  document.getElementById('settingsEmailInput').value = currentUser.email || '';

  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';
  document.getElementById('welcomeGreeting').textContent = `${timeGreeting}, ${currentUser.name.split(' ')[0]}!`;
}

async function startApp() {
  authScreen.style.display = 'none';
  appScreen.style.display = 'flex';

  document.getElementById('teamSelector').style.display = 'block';
  document.getElementById('currentTeamName').textContent = TEAM_NAME;
  document.getElementById('topbarTeamName').textContent = TEAM_NAME;
  document.getElementById('teamPageName').textContent = TEAM_NAME;
  document.getElementById('chatChannelTeamName').textContent = TEAM_NAME.toLowerCase().replace(/\s+/g, '-');
  document.getElementById('chatHeaderTitle').textContent = `# ${TEAM_NAME}`;

  const idLabel = TEAM_ID || 'No Team Joined';
  document.getElementById('teamIdDisplay').textContent = idLabel;
  document.getElementById('teamPageId').textContent = idLabel;

  updateUserUI();
  renderNotifications();
  applyPreferencesUI();
  refreshIcons();

  if (!TEAM_ID) {
    openTeamModal();
    tasks = [];
    renderAllViews();
    return;
  }

  initSocket();
  await Promise.all([loadTasks(), loadTeam()]);
  requestNotificationPermission();
}

if (token && currentUser) {
  startApp();
} else {
  refreshIcons();
}

/* ============ NOTIFICATIONS & SOUND ============ */
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}
function notify(title, body) {
  if (!prefs.sound) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: getUserAvatarUrl(title) });
  }
}
function beep() {
  if (!prefs.sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 780;
    gain.gain.value = 0.04;
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {}
}

function logActivity(text, icon = 'activity') {
  activityLog.unshift({
    text,
    icon,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  });
  if (activityLog.length > 15) activityLog.pop();
  renderDashboard();
}

/* ============ SOCKET.IO ============ */
function initSocket() {
  socket = io(SOCKET_URL);
  socket.emit('join:team', { teamId: TEAM_ID, userId: currentUser.id });

  socket.on('task:created', (t) => {
    if (t.teamId !== TEAM_ID) return;
    if (!tasks.find(x => x._id === t._id)) tasks.push(t);
    renderAllViews();
    logActivity(`New task created: "${t.title}"`, 'plus-circle');
    pushNotification(`Task added: ${t.title}`, 'task');
    toast('New task added!', 'success');
    beep();
  });

  socket.on('task:updated', (t) => {
    if (t.teamId !== TEAM_ID) return;
    const i = tasks.findIndex(x => x._id === t._id);
    if (i >= 0) tasks[i] = t; else tasks.push(t);
    renderAllViews();
    logActivity(`Task updated: "${t.title}" (${t.status})`, 'refresh-cw');
  });

  socket.on('task:deleted', (id) => {
    const removed = tasks.find(t => t._id === id);
    tasks = tasks.filter(t => t._id !== id);
    renderAllViews();
    if (removed) logActivity(`Task removed: "${removed.title}"`, 'trash-2');
  });

  socket.on('chat:message', (msg) => {
    const isMine = msg.senderName === currentUser.name;
    addChatMessage('chatMessages', msg.senderName, msg.text, isMine ? 'mine' : 'other');
    if (!isMine) {
      notify(msg.senderName, msg.text);
      beep();
      pushNotification(`${msg.senderName}: ${msg.text}`, 'chat');
      const chatPanel = document.getElementById('tab-chat');
      if (!chatPanel.classList.contains('active')) {
        const badge = document.getElementById('navUnreadChat');
        const nextCount = (Number(badge.textContent) || 0) + 1;
        badge.textContent = nextCount;
        badge.style.display = 'inline-block';
      }
    }
  });

  loadMessages();
}

async function loadMessages() {
  try {
    const res = await fetch(`${API}/chat/${TEAM_ID}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      const msgs = await res.json();
      const box = document.getElementById('chatMessages');
      box.innerHTML = '';
      if (!msgs.length) {
        box.innerHTML = `<div class="empty-state"><i data-lucide="message-square"></i><h4>Start the conversation</h4><p>Send a message to collaborate with ${escapeHtml(TEAM_NAME)} in real time.</p></div>`;
        refreshIcons();
        return;
      }
      msgs.forEach(m => {
        const isMine = m.senderName === currentUser.name;
        addChatMessage('chatMessages', m.senderName, m.text, isMine ? 'mine' : 'other', m.createdAt);
      });
    }
  } catch {}
}

/* ============ TASKS & RENDERING ============ */
async function loadTasks() {
  try {
    const res = await fetch(`${API}/tasks?teamId=${TEAM_ID}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (res.ok) {
      tasks = await res.json();
      if (!activityLog.length && tasks.length) {
        tasks.slice(-5).reverse().forEach(t => {
          activityLog.push({
            text: `${t.status === 'done' ? 'Completed' : 'Tracked'} "${t.title}"`,
            icon: t.status === 'done' ? 'check-circle-2' : 'layers',
            time: t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'Workspace'
          });
        });
      }
      renderAllViews();
    } else if (res.status === 403) {
      toast('Access Denied to this team', 'error');
    }
  } catch {
    toast('Could not load tasks', 'error');
  }
}

function renderAllViews() {
  renderBoard();
  renderDashboard();
  renderMyTasks();
  if (document.getElementById('tab-analytics')?.classList.contains('active')) {
    drawCharts();
  }
  const activeCount = tasks.filter(t => t.status !== 'done').length;
  const pill = document.getElementById('navMyTasksCount');
  if (pill) pill.textContent = activeCount;
  refreshIcons();
}

function getFilteredAndSortedTasks() {
  let list = [...tasks];
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(t =>
      (t.title || '').toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.tags || []).some(tag => tag.toLowerCase().includes(q))
    );
  }
  if (boardPriorityFilter !== 'all') {
    list = list.filter(t => t.priority === boardPriorityFilter);
  }
  const prioWeight = { high: 3, medium: 2, low: 1 };
  if (boardSort === 'priority') {
    list.sort((a, b) => (prioWeight[b.priority] || 0) - (prioWeight[a.priority] || 0));
  } else if (boardSort === 'due') {
    list.sort((a, b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate) - new Date(b.dueDate);
    });
  } else if (boardSort === 'alpha') {
    list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
  }
  return list;
}

function isTaskOverdue(t) {
  if (!t.dueDate || t.status === 'done') return false;
  const due = new Date(t.dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return due < today;
}

/* ============ 1. DASHBOARD VIEW ============ */
function renderDashboard() {
  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'done').length;
  const progress = tasks.filter(t => t.status === 'progress').length;
  const todo = tasks.filter(t => t.status === 'todo').length;
  const overdue = tasks.filter(isTaskOverdue).length;

  const donePct = total ? Math.round((done / total) * 100) : 0;
  const progPct = total ? Math.round((progress / total) * 100) : 0;
  const todoPct = total ? Math.round((todo / total) * 100) : 0;

  document.getElementById('dashTotal').textContent = total;
  document.getElementById('dashDone').textContent = done;
  document.getElementById('dashProgress').textContent = progress;
  document.getElementById('dashOverdue').textContent = overdue;

  document.getElementById('kpiTotalBadge').textContent = `${teamMembers.length || 1} members`;
  document.getElementById('kpiDonePct').textContent = `${donePct}% completed`;
  document.getElementById('kpiProgressPct').textContent = `${progPct}% active`;
  const ovBadge = document.getElementById('kpiOverdueBadge');
  ovBadge.textContent = overdue > 0 ? `${overdue} needs action` : 'On schedule';
  ovBadge.className = `kpi-badge ${overdue > 0 ? 'danger' : 'success'}`;

  // Recent Tasks
  const recentEl = document.getElementById('dashRecentTasks');
  const recentList = [...tasks].slice(-5).reverse();
  recentEl.innerHTML = recentList.length ? recentList.map(t => `
    <div class="mini-task-row">
      <div class="mini-task-left">
        <span class="status-dot ${t.status}"></span>
        <div style="min-width:0">
          <div class="mini-task-title">${escapeHtml(t.title)}</div>
          <div class="mini-task-sub">${t.status === 'done' ? 'Completed' : t.status === 'progress' ? 'In Progress' : 'To Do'}</div>
        </div>
      </div>
      <span class="prio-badge ${t.priority}">${t.priority}</span>
    </div>
  `).join('') : `<div class="empty-state"><i data-lucide="inbox"></i><h4>No tasks yet</h4><p>Create your first task to see workspace activity here.</p></div>`;

  // Upcoming Deadlines
  const upcomingEl = document.getElementById('dashUpcomingDeadlines');
  const withDates = tasks
    .filter(t => t.dueDate && t.status !== 'done')
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 5);

  upcomingEl.innerHTML = withDates.length ? withDates.map(t => {
    const ov = isTaskOverdue(t);
    const dateStr = new Date(t.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `
      <div class="mini-task-row">
        <div class="mini-task-left">
          <span class="status-dot ${t.status}"></span>
          <div style="min-width:0">
            <div class="mini-task-title">${escapeHtml(t.title)}</div>
            <div class="mini-task-sub">Priority: ${t.priority}</div>
          </div>
        </div>
        <span class="badge-pill ${ov ? 'red' : 'amber'}">${ov ? 'Overdue · ' : 'Due '}${dateStr}</span>
      </div>`;
  }).join('') : `<div class="empty-state"><i data-lucide="calendar-check"></i><h4>No upcoming deadlines</h4><p>Tasks with due dates will appear here automatically.</p></div>`;

  // Task Completion Progress
  document.getElementById('dashCompletionPct').textContent = `${donePct}% Complete`;
  document.getElementById('dashProgressSection').innerHTML = `
    <div>
      <div class="prog-row-head"><span>Completed (Done)</span><span>${done} / ${total} (${donePct}%)</span></div>
      <div class="prog-track"><div class="prog-fill green" style="width:${donePct}%"></div></div>
    </div>
    <div>
      <div class="prog-row-head"><span>In Progress</span><span>${progress} / ${total} (${progPct}%)</span></div>
      <div class="prog-track"><div class="prog-fill amber" style="width:${progPct}%"></div></div>
    </div>
    <div>
      <div class="prog-row-head"><span>To Do (Backlog)</span><span>${todo} / ${total} (${todoPct}%)</span></div>
      <div class="prog-track"><div class="prog-fill indigo" style="width:${todoPct}%"></div></div>
    </div>
  `;

  // Recent Team Activity
  const actEl = document.getElementById('dashTeamActivity');
  actEl.innerHTML = activityLog.length ? activityLog.slice(0, 5).map(a => `
    <div class="activity-item">
      <div class="activity-icon"><i data-lucide="${a.icon || 'activity'}"></i></div>
      <div class="activity-text">
        <div>${escapeHtml(a.text)}</div>
        <div class="activity-time">${escapeHtml(a.time)}</div>
      </div>
    </div>
  `).join('') : `<div class="empty-state"><i data-lucide="sparkles"></i><h4>All quiet right now</h4><p>Live updates appear here when teammates create or move tasks.</p></div>`;
}

/* ============ 2. MY TASKS TABLE VIEW ============ */
function renderMyTasks() {
  const tbody = document.getElementById('myTasksTableBody');
  if (!tbody) return;
  const stFilter = document.getElementById('myTasksStatusFilter')?.value || 'all';
  const prFilter = document.getElementById('myTasksPriorityFilter')?.value || 'all';

  let list = [...tasks];
  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    list = list.filter(t => (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q));
  }
  if (stFilter !== 'all') list = list.filter(t => t.status === stFilter);
  if (prFilter !== 'all') list = list.filter(t => t.priority === prFilter);

  document.getElementById('myTasksMeta').textContent = `Showing ${list.length} of ${tasks.length} workspace tasks`;

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i data-lucide="clipboard-list"></i><h4>No matching tasks</h4><p>Try clearing filters or click "+ New Task" to create one.</p></div></td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(t => {
    const statusLabel = t.status === 'done' ? 'Done' : t.status === 'progress' ? 'In Progress' : 'To Do';
    const statusCls = t.status === 'done' ? 'green' : t.status === 'progress' ? 'amber' : 'indigo';
    const dueStr = t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—';
    const tagsHtml = (t.tags || []).slice(0, 3).map(tg => `<span class="tag">${escapeHtml(tg)}</span>`).join(' ');
    return `
      <tr>
        <td>
          <strong>${escapeHtml(t.title)}</strong>
          ${t.description ? `<div class="muted" style="font-size:12px">${escapeHtml(t.description)}</div>` : ''}
        </td>
        <td><span class="badge-pill ${statusCls}">${statusLabel}</span></td>
        <td><span class="prio-badge ${t.priority}">${t.priority}</span></td>
        <td class="${isTaskOverdue(t) ? 'due overdue' : 'muted'}">${dueStr}</td>
        <td>${tagsHtml || '<span class="muted">—</span>'}</td>
        <td class="text-right">
          <button type="button" class="card-icon-action" onclick="openEditTaskModal('${t._id}')" title="Edit Task"><i data-lucide="pencil"></i></button>
          <button type="button" class="card-icon-action del" onclick="deleteTask('${t._id}')" title="Delete Task"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>`;
  }).join('');
}

document.getElementById('myTasksStatusFilter').onchange = () => { renderMyTasks(); refreshIcons(); };
document.getElementById('myTasksPriorityFilter').onchange = () => { renderMyTasks(); refreshIcons(); };

/* ============ 3. KANBAN BOARD ============ */
function renderBoard() {
  const filtered = getFilteredAndSortedTasks();
  ['todo', 'progress', 'done'].forEach(status => {
    const col = document.getElementById(`col-${status}`);
    if (!col) return;
    col.innerHTML = '';
    const items = filtered.filter(t => t.status === status);
    document.getElementById(`count-${status}`).textContent = items.length;
    if (!items.length) {
      col.innerHTML = `<div class="empty-state" style="padding:24px 10px"><p>No tasks in this column</p></div>`;
    } else {
      items.forEach(t => col.appendChild(makeCard(t)));
    }
  });

  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'done').length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('progressBar').style.width = pct + '%';
  document.getElementById('boardMeta').textContent = `${done}/${total} tasks completed · ${pct}% progress`;
}

function makeCard(t) {
  const card = document.createElement('div');
  card.className = `task-card ${t.priority}`;
  card.draggable = true;
  card.dataset.id = t._id;

  card.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', t._id);
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));

  let dueHtml = '<span class="ind-item"><i data-lucide="calendar"></i> No due date</span>';
  if (t.dueDate) {
    const d = new Date(t.dueDate);
    const now = new Date();
    const days = Math.ceil((d - now) / 86400000);
    const cls = isTaskOverdue(t) ? 'overdue' : days <= 2 ? 'soon' : '';
    const label = isTaskOverdue(t) ? 'Overdue' : days === 0 ? 'Today' : `${days}d left`;
    dueHtml = `<span class="ind-item due ${cls}"><i data-lucide="calendar"></i> ${label}</span>`;
  }

  const tagsHtml = (t.tags || []).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
  const assignee = teamMembers.find(m => m._id === t.assignedTo || m.name === t.assignedTo) || teamMembers[0];
  const assigneeAvatar = assignee ? (assignee.avatar || getUserAvatarUrl(assignee.name)) : getUserAvatarUrl(currentUser?.name);

  card.innerHTML = `
    <div class="task-card-top">
      <span class="prio-badge ${t.priority}">${t.priority}</span>
      <div class="task-card-menu">
        <button type="button" class="card-icon-action" onclick="openEditTaskModal('${t._id}')" title="Edit"><i data-lucide="pencil"></i></button>
        <button type="button" class="card-icon-action del" onclick="deleteTask('${t._id}')" title="Delete"><i data-lucide="trash-2"></i></button>
      </div>
    </div>
    <h5>${escapeHtml(t.title)}</h5>
    ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ''}
    ${tagsHtml ? `<div class="task-tags">${tagsHtml}</div>` : ''}
    <div class="task-footer">
      <div class="task-indicators">
        ${dueHtml}
        <span class="ind-item" title="Tags"><i data-lucide="tag"></i> ${(t.tags || []).length}</span>
      </div>
      <div class="task-assignee-chip" title="${escapeHtml(assignee?.name || currentUser?.name || 'Team')}">
        <img src="${assigneeAvatar}" alt="" />
      </div>
    </div>
    <div class="task-quick-move">
      <button type="button" class="${t.status === 'todo' ? 'active-stage' : ''}" onclick="moveTask('${t._id}','todo')">To Do</button>
      <button type="button" class="${t.status === 'progress' ? 'active-stage' : ''}" onclick="moveTask('${t._id}','progress')">In Progress</button>
      <button type="button" class="${t.status === 'done' ? 'active-stage' : ''}" onclick="moveTask('${t._id}','done')">Done</button>
    </div>`;
  return card;
}

window.moveTask = async (id, status) => {
  await fetch(`${API}/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ status })
  });
};

window.deleteTask = async (id) => {
  if (!confirm('Delete this task?')) return;
  await fetch(`${API}/tasks/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  toast('Task deleted', 'success');
};

/* ============ DRAG & DROP ============ */
document.querySelectorAll('.column').forEach(col => {
  col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
  col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.classList.remove('drag-over');
    const id = e.dataTransfer.getData('text/plain');
    const status = col.querySelector('.cards').dataset.status;
    if (id && status) moveTask(id, status);
  });
});

/* ============ SEARCH, FILTER & SORT ============ */
function syncSearchInputs(val) {
  searchQuery = val;
  const g = document.getElementById('globalSearchInput');
  const b = document.getElementById('searchInput');
  if (g && g.value !== val) g.value = val;
  if (b && b.value !== val) b.value = val;
  renderAllViews();
}
document.getElementById('searchInput').oninput = (e) => syncSearchInputs(e.target.value);
document.getElementById('globalSearchInput').oninput = (e) => syncSearchInputs(e.target.value);

document.getElementById('boardPriorityFilter').onchange = (e) => {
  boardPriorityFilter = e.target.value;
  renderBoard();
  refreshIcons();
};
document.getElementById('boardSortSelect').onchange = (e) => {
  boardSort = e.target.value;
  renderBoard();
  refreshIcons();
};
document.getElementById('boardCompactBtn').onclick = () => {
  prefs.compact = !prefs.compact;
  localStorage.setItem('tf_prefs', JSON.stringify(prefs));
  applyPreferencesUI();
};

/* ============ CREATE / EDIT TASK MODAL ============ */
const taskModal = document.getElementById('taskModal');

function populateAssigneeDropdown() {
  const sel = document.getElementById('tAssignee');
  if (!sel) return;
  const opts = ['<option value="">Team Unassigned</option>'];
  teamMembers.forEach(m => {
    opts.push(`<option value="${escapeHtml(m._id || m.name)}">${escapeHtml(m.name)}</option>`);
  });
  sel.innerHTML = opts.join('');
}

window.openCreateTaskModal = (defaultStatus = 'todo') => {
  if (!TEAM_ID) return toast('Join or create a team first!', 'error');
  editingTaskId = null;
  populateAssigneeDropdown();
  document.getElementById('taskModalTitle').textContent = 'Create New Task';
  document.getElementById('saveTaskBtnText').textContent = 'Create Task';
  document.getElementById('tTitle').value = '';
  document.getElementById('tDesc').value = '';
  document.getElementById('tStatus').value = defaultStatus;
  document.getElementById('tPriority').value = 'medium';
  document.getElementById('tTags').value = '';
  document.getElementById('tDue').value = '';
  taskModal.classList.add('active');
  refreshIcons();
  setTimeout(() => document.getElementById('tTitle').focus(), 80);
};

window.openEditTaskModal = (id) => {
  const t = tasks.find(x => x._id === id);
  if (!t) return;
  editingTaskId = id;
  populateAssigneeDropdown();
  document.getElementById('taskModalTitle').textContent = 'Edit Task';
  document.getElementById('saveTaskBtnText').textContent = 'Save Changes';
  document.getElementById('tTitle').value = t.title || '';
  document.getElementById('tDesc').value = t.description || '';
  document.getElementById('tStatus').value = t.status || 'todo';
  document.getElementById('tPriority').value = t.priority || 'medium';
  document.getElementById('tTags').value = (t.tags || []).join(', ');
  document.getElementById('tDue').value = t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : '';
  taskModal.classList.add('active');
  refreshIcons();
};

document.getElementById('addTaskBtn').onclick = () => openCreateTaskModal('todo');
document.getElementById('topbarNewTaskBtn').onclick = () => openCreateTaskModal('todo');
window.closeTaskModal = () => taskModal.classList.remove('active');

document.getElementById('saveTask').onclick = async () => {
  const title = document.getElementById('tTitle').value.trim();
  if (!title) return toast('Task title is required', 'error');

  const body = {
    title,
    description: document.getElementById('tDesc').value,
    priority: document.getElementById('tPriority').value,
    status: document.getElementById('tStatus').value,
    tags: document.getElementById('tTags').value.split(',').map(s => s.trim()).filter(Boolean),
    dueDate: document.getElementById('tDue').value || null,
    teamId: TEAM_ID
  };

  const url = editingTaskId ? `${API}/tasks/${editingTaskId}` : `${API}/tasks`;
  const method = editingTaskId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body)
  });

  if (res.ok) {
    closeTaskModal();
    toast(editingTaskId ? 'Task updated!' : 'Task created!', 'success');
  } else {
    toast('Failed to save task', 'error');
  }
};

/* ============ TEAM CHAT ============ */
document.getElementById('emojiToggleBtn').onclick = () => {
  const bar = document.getElementById('emojiPickerBar');
  bar.style.display = bar.style.display === 'none' ? 'flex' : 'none';
};

window.insertEmoji = (emoji) => {
  const input = document.getElementById('chatInput');
  input.value += emoji;
  input.focus();
};

document.getElementById('sendChatBtn').onclick = () => {
  if (!TEAM_ID) return toast('Join a team first!', 'error');
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;
  socket.emit('chat:message', {
    teamId: TEAM_ID,
    senderId: currentUser.id,
    senderName: currentUser.name,
    text
  });
  input.value = '';
  document.getElementById('emojiPickerBar').style.display = 'none';
};

document.getElementById('chatInput').onkeydown = (e) => {
  if (e.key === 'Enter') document.getElementById('sendChatBtn').click();
};

function addChatMessage(cid, sender, text, cls, timestamp = null) {
  const container = document.getElementById(cid);
  const empty = container.querySelector('.empty-state');
  if (empty) empty.remove();

  const row = document.createElement('div');
  row.className = `msg-row ${cls}`;
  const timeStr = timestamp
    ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const formattedText = escapeHtml(text).replace(/\*\*(.*?)\*\*/g, '<b>$1</b>');
  const avatarHtml = cls === 'bot'
    ? `<div class="msg-avatar ai"><i data-lucide="bot"></i></div>`
    : `<div class="msg-avatar"><img src="${getUserAvatarUrl(sender)}" alt="" /></div>`;

  row.innerHTML = `
    ${avatarHtml}
    <div class="msg-bubble ${cls}">
      <div class="msg-meta">
        <strong>${escapeHtml(sender || 'User')}</strong>
        <span>${timeStr}</span>
      </div>
      <div>${formattedText}</div>
    </div>`;

  container.appendChild(row);
  container.scrollTop = container.scrollHeight;
  refreshIcons();
}

/* ============ AI ASSISTANT ============ */
window.quickPrompt = (text) => {
  document.getElementById('aiInput').value = text;
  document.getElementById('sendAiBtn').click();
};

document.getElementById('sendAiBtn').onclick = async () => {
  const input = document.getElementById('aiInput');
  const message = input.value.trim();
  if (!message) return;

  addChatMessage('aiMessages', currentUser?.name || 'You', message, 'mine');
  input.value = '';

  const typing = document.getElementById('aiTypingIndicator');
  typing.style.display = 'flex';
  refreshIcons();

  try {
    const res = await fetch(`${API}/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ message })
    });
    const data = await res.json();
    typing.style.display = 'none';
    addChatMessage('aiMessages', 'TaskFlow AI Assistant', data.reply, 'bot');
  } catch {
    typing.style.display = 'none';
    addChatMessage('aiMessages', 'TaskFlow AI Assistant', 'Connection error. Please try again.', 'bot');
  }
};

document.getElementById('aiInput').onkeydown = (e) => {
  if (e.key === 'Enter') document.getElementById('sendAiBtn').click();
};

/* ============ TEAM MANAGEMENT ============ */
async function loadTeam() {
  if (!TEAM_ID) return;
  try {
    const res = await fetch(`${API}/team/${TEAM_ID}/members`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return;
    teamMembers = await res.json();

    const grid = document.getElementById('teamGrid');
    grid.innerHTML = teamMembers.map((m, idx) => {
      const av = m.avatar || getUserAvatarUrl(m.name);
      const role = idx === 0 ? 'Workspace Lead' : 'Team Member';
      return `
        <div class="team-card">
          <div class="member-avatar-wrap">
            <img src="${av}" alt="${escapeHtml(m.name)}" />
            <span class="presence-dot" title="Active in Workspace"></span>
          </div>
          <h5>${escapeHtml(m.name)}</h5>
          <p class="member-email">${escapeHtml(m.email)}</p>
          <span class="badge-pill indigo">${role}</span>
          <div class="member-stats-row">
            <div class="m-stat">
              <strong>${tasks.length}</strong>
              <span>Team Tasks</span>
            </div>
            <div class="m-stat">
              <strong>${tasks.filter(t => t.status === 'done').length}</strong>
              <span>Completed</span>
            </div>
          </div>
        </div>`;
    }).join('');

    // Populate Chat Member List
    document.getElementById('chatMemberCount').textContent = teamMembers.length;
    document.getElementById('chatMemberList').innerHTML = teamMembers.map(m => `
      <div class="chat-member-row">
        <img src="${m.avatar || getUserAvatarUrl(m.name)}" alt="" />
        <span>${escapeHtml(m.name)}</span>
        <span class="pulse-dot"></span>
      </div>
    `).join('');

    renderDashboard();
    refreshIcons();
  } catch {}
}

/* ============ ANALYTICS (5 CHARTS ON REAL DATA) ============ */
function drawCharts() {
  const total = tasks.length;
  const done = tasks.filter(t => t.status === 'done').length;
  const progress = tasks.filter(t => t.status === 'progress').length;
  const todo = tasks.filter(t => t.status === 'todo').length;
  const overdue = tasks.filter(isTaskOverdue).length;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statDone').textContent = done;
  document.getElementById('statProgress').textContent = progress;
  document.getElementById('statOverdue').textContent = overdue;

  const css = getComputedStyle(document.documentElement);
  const text = css.getPropertyValue('--text').trim() || '#1E293B';
  const muted = css.getPropertyValue('--text-muted').trim() || '#64748B';
  const surface = css.getPropertyValue('--surface').trim() || '#FFFFFF';
  const border = css.getPropertyValue('--border').trim() || '#E2E8F0';

  // 1. Task Distribution – Doughnut Chart
  const pie = document.getElementById('chartPie');
  if (pie) {
    const ctx = pie.getContext('2d');
    ctx.clearRect(0, 0, pie.width, pie.height);
    const data = [
      { l: 'To Do', v: todo, c: '#6366F1' },
      { l: 'In Progress', v: progress, c: '#F59E0B' },
      { l: 'Done', v: done, c: '#22C55E' }
    ];
    const sum = data.reduce((a, b) => a + b.v, 0) || 1;
    let start = -Math.PI / 2;
    data.forEach(d => {
      const angle = (d.v / sum) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(180, 120);
      ctx.arc(180, 120, 92, start, start + angle);
      ctx.closePath();
      ctx.fillStyle = d.c;
      ctx.fill();
      start += angle;
    });
    ctx.beginPath();
    ctx.arc(180, 120, 56, 0, Math.PI * 2);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.fillStyle = text;
    ctx.font = 'bold 22px Inter, system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(total, 180, 122);
    ctx.fillStyle = muted;
    ctx.font = '11px Inter, system-ui';
    ctx.fillText('TOTAL TASKS', 180, 138);

    document.getElementById('legendPie').innerHTML = data.map(d =>
      `<span class="legend-item"><span class="legend-swatch" style="background:${d.c}"></span>${d.l}: <strong>${d.v}</strong></span>`
    ).join('');
  }

  // 2. Priority Breakdown – Pie Chart
  const prioCanvas = document.getElementById('chartPriorityPie');
  if (prioCanvas) {
    const ctx = prioCanvas.getContext('2d');
    ctx.clearRect(0, 0, prioCanvas.width, prioCanvas.height);
    const pData = [
      { l: 'High', v: tasks.filter(t => t.priority === 'high').length, c: '#EF4444' },
      { l: 'Medium', v: tasks.filter(t => t.priority === 'medium').length, c: '#F59E0B' },
      { l: 'Low', v: tasks.filter(t => t.priority === 'low').length, c: '#22C55E' }
    ];
    const sum = pData.reduce((a, b) => a + b.v, 0) || 1;
    let start = -Math.PI / 2;
    pData.forEach(d => {
      const angle = (d.v / sum) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(180, 120);
      ctx.arc(180, 120, 92, start, start + angle);
      ctx.closePath();
      ctx.fillStyle = d.c;
      ctx.fill();
      start += angle;
    });
    document.getElementById('legendPriority').innerHTML = pData.map(d =>
      `<span class="legend-item"><span class="legend-swatch" style="background:${d.c}"></span>${d.l}: <strong>${d.v}</strong></span>`
    ).join('');
  }

  // 3. Task Completion – Line Chart (Grouped by task creation / due dates)
  const lineCanvas = document.getElementById('chartLine');
  if (lineCanvas) {
    const ctx = lineCanvas.getContext('2d');
    ctx.clearRect(0, 0, lineCanvas.width, lineCanvas.height);
    const points = [
      { label: 'Backlog', val: todo },
      { label: 'Active', val: todo + progress },
      { label: 'Completed', val: done },
      { label: 'Total Scope', val: total }
    ];
    const maxV = Math.max(...points.map(p => p.val), 1);
    const padL = 46, padR = 30, padT = 26, padB = 38;
    const w = lineCanvas.width - padL - padR;
    const h = lineCanvas.height - padT - padB;

    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const y = padT + (h / 3) * g;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + w, y);
      ctx.stroke();
    }

    ctx.strokeStyle = '#6366F1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    points.forEach((pt, idx) => {
      const x = padL + (w / (points.length - 1)) * idx;
      const y = padT + h - (pt.val / maxV) * h;
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    points.forEach((pt, idx) => {
      const x = padL + (w / (points.length - 1)) * idx;
      const y = padT + h - (pt.val / maxV) * h;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#8B5CF6';
      ctx.fill();
      ctx.fillStyle = text;
      ctx.font = 'bold 12px Inter, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(pt.val, x, y - 10);
      ctx.fillStyle = muted;
      ctx.font = '11px Inter, system-ui';
      ctx.fillText(pt.label, x, lineCanvas.height - 12);
    });
  }

  // 4. Weekly Productivity – Bar Chart (By weekday from real task dates)
  const bar = document.getElementById('chartBar');
  if (bar) {
    const ctx = bar.getContext('2d');
    ctx.clearRect(0, 0, bar.width, bar.height);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const counts = [0, 0, 0, 0, 0, 0, 0];
    tasks.forEach(t => {
      const rawDate = t.dueDate || t.createdAt;
      if (rawDate) {
        const d = new Date(rawDate);
        if (!isNaN(d)) counts[d.getDay()]++;
      }
    });
    const max = Math.max(...counts, 1);
    const barW = 36;
    const gap = (bar.width - 70) / 7;
    days.forEach((day, i) => {
      const x = 42 + i * gap;
      const h = (counts[i] / max) * 140;
      ctx.fillStyle = '#6366F1';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, 180 - h, barW, h, [6, 6, 0, 0]) : ctx.rect(x, 180 - h, barW, h);
      ctx.fill();
      ctx.fillStyle = text;
      ctx.font = 'bold 12px Inter, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(counts[i], x + barW / 2, 173 - h);
      ctx.fillStyle = muted;
      ctx.font = '12px Inter, system-ui';
      ctx.fillText(day, x + barW / 2, 202);
    });
  }

  // 5. Team Performance – Comparison Chart
  const teamCanvas = document.getElementById('chartTeamPerf');
  if (teamCanvas) {
    const ctx = teamCanvas.getContext('2d');
    ctx.clearRect(0, 0, teamCanvas.width, teamCanvas.height);
    const roster = teamMembers.length ? teamMembers : [{ name: currentUser?.name || 'Workspace' }];
    const maxVal = Math.max(total, 1);
    const colSpace = Math.min(180, (teamCanvas.width - 80) / roster.length);

    roster.forEach((m, idx) => {
      const x = 60 + idx * colSpace;
      const totalH = (total / maxVal) * 140;
      const doneH = (done / maxVal) * 140;

      ctx.fillStyle = '#6366F1';
      ctx.fillRect(x, 180 - totalH, 28, totalH);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(x + 34, 180 - doneH, 28, doneH);

      ctx.fillStyle = text;
      ctx.font = 'bold 12px Inter, system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(escapeHtml(m.name).slice(0, 12), x + 31, 205);
    });

    ctx.fillStyle = '#6366F1';
    ctx.fillRect(teamCanvas.width - 210, 16, 12, 12);
    ctx.fillStyle = muted;
    ctx.textAlign = 'left';
    ctx.font = '12px Inter, system-ui';
    ctx.fillText('Workspace Tasks', teamCanvas.width - 192, 26);

    ctx.fillStyle = '#22C55E';
    ctx.fillRect(teamCanvas.width - 210, 36, 12, 12);
    ctx.fillStyle = muted;
    ctx.fillText('Completed', teamCanvas.width - 192, 46);
  }
}

/* ============ CONTACT SUPPORT ============ */
document.getElementById('contactForm').onsubmit = async (e) => {
  e.preventDefault();
  const body = {
    name: document.getElementById('cName').value,
    email: document.getElementById('cEmail').value,
    subject: document.getElementById('cSubject').value,
    message: document.getElementById('cMessage').value
  };
  const status = document.getElementById('contactStatus');
  try {
    const res = await fetch(`${API}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (res.ok) {
      status.textContent = "✅ Message sent! We'll reply soon.";
      status.style.color = 'var(--success)';
      e.target.reset();
      toast('Message sent!', 'success');
    } else {
      status.textContent = '❌ Failed. Try again.';
      status.style.color = 'var(--danger)';
    }
  } catch {
    status.textContent = '❌ Network error. Try again.';
    status.style.color = 'var(--danger)';
  }
};

/* ============ SETTINGS & PREFERENCES ============ */
function applyPreferencesUI() {
  const soundEl = document.getElementById('prefSoundToggle');
  const compactEl = document.getElementById('prefCompactToggle');
  const boardEl = document.getElementById('kanbanBoard');
  if (soundEl) soundEl.checked = !!prefs.sound;
  if (compactEl) compactEl.checked = !!prefs.compact;
  if (boardEl) boardEl.classList.toggle('compact', !!prefs.compact);
}

document.getElementById('regenerateAvatarBtn').onclick = () => {
  avatarSeedOffset += 1;
  localStorage.setItem('tf_avatar_seed', String(avatarSeedOffset));
  updateUserUI();
  toast('Avatar refreshed!', 'success');
};

document.getElementById('saveSettingsBtn').onclick = () => {
  const newName = document.getElementById('settingsNameInput').value.trim();
  if (newName && currentUser) {
    currentUser.name = newName;
    localStorage.setItem('user', JSON.stringify(currentUser));
  }
  prefs.sound = document.getElementById('prefSoundToggle').checked;
  prefs.compact = document.getElementById('prefCompactToggle').checked;
  localStorage.setItem('tf_prefs', JSON.stringify(prefs));
  applyPreferencesUI();
  updateUserUI();
  toast('Settings saved!', 'success');
};

document.getElementById('cancelSettingsBtn').onclick = () => {
  updateUserUI();
  applyPreferencesUI();
  toast('Changes reverted', 'info');
};

/* ============ KEYBOARD SHORTCUTS ============ */
document.addEventListener('keydown', (e) => {
  // Agar input/textarea/select me type ho raha hai, toh shortcuts skip karo
  if (e.target.matches('input, textarea, select')) {
    if (e.key === 'Escape') e.target.blur();
    return;
  }

  // Modal khula hai? Toh sirf Esc kaam kare
  const anyModalOpen = document.querySelector('.modal.active');
  if (anyModalOpen) {
    if (e.key === 'Escape') {
      closeTaskModal();
      closeTeamModal();
      closeAllDropdowns();
      document.getElementById('resetModal')?.classList.remove('active');
    }
    return;
  }

  // N → New Task
  if (e.key === 'n' || e.key === 'N') {
    e.preventDefault();
    openCreateTaskModal('todo');
    return;
  }

  // / → Global Search
  if (e.key === '/') {
    e.preventDefault();
    const g = document.getElementById('globalSearchInput');
    const b = document.getElementById('searchInput');
    if (g && g.offsetParent !== null) g.focus();
    else if (b) b.focus();
    return;
  }

  // Tab switching with numbers 1-5
  const tabShortcuts = {
    '1': 'dashboard',
    '2': 'mytasks',
    '3': 'board',
    '4': 'chat',
    '5': 'ai'
  };
  if (tabShortcuts[e.key]) {
    e.preventDefault();
    switchTab(tabShortcuts[e.key]);
    return;
  }

  // Ctrl/Cmd + K → Quick theme toggle
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    return;
  }

  // ? → Show shortcuts help (optional)
  if (e.key === '?') {
    e.preventDefault();
    toast('Shortcuts: N = New Task | / = Search | 1-5 = Tabs | Esc = Close | Ctrl+K = Theme', 'info');
    return;
  }

  // Esc → Close all modals/dropdowns
  if (e.key === 'Escape') {
    closeTaskModal();
    closeTeamModal();
    closeAllDropdowns();
    document.getElementById('resetModal')?.classList.remove('active');
  }
});

/* ============ UTIL ============ */
function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

/* ============ RESET PASSWORD (OTP VERIFY) ============ */
document.getElementById('submitResetBtn').onclick = async () => {
  const email = document.getElementById('resetEmail').value;
  const otp = document.getElementById('resetOtp').value.trim();
  const newPassword = document.getElementById('resetNewPass').value;

  // Validation
  if (!otp || !newPassword) {
    return toast('OTP and new password are required', 'error');
  }
  if (newPassword.length < 6) {
    return toast('Password must be at least 6 characters', 'error');
  }

  const btn = document.getElementById('submitResetBtn');
  const originalText = btn.innerHTML;
  btn.innerHTML = 'Verifying...';
  btn.disabled = true;

  try {
    const res = await fetch(`${API}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, newPassword })
    });
    
    const data = await res.json();
    
    if (res.ok) {
      toast('Password updated! Please login.', 'success');
      document.getElementById('resetModal').classList.remove('active');
      document.getElementById('passField').value = '';
      document.getElementById('resetOtp').value = '';
      document.getElementById('resetNewPass').value = '';
    } else {
      toast(data.error || 'Failed to reset password', 'error');
    }
  } catch (err) {
    toast('Network error. Try again.', 'error');
  } finally {
    btn.innerHTML = originalText;
    btn.disabled = false;
  }
};
/* ============ ADMIN PANEL ============ */
async function loadAdminPanel() {
  if (!token) return;
  try {
    const [statsRes, contactsRes, usersRes] = await Promise.all([
      fetch(`${API}/admin/stats`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API}/admin/contacts`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${API}/admin/users`, { headers: { Authorization: `Bearer ${token}` } })
    ]);

    if (statsRes.status === 403) {
      toast('Admin access only', 'error');
      return;
    }

    if (statsRes.ok) {
      const stats = await statsRes.json();
      document.getElementById('adminTotalUsers').textContent = stats.users || 0;
      document.getElementById('adminTotalTasks').textContent = stats.tasks || 0;
      document.getElementById('adminTotalContacts').textContent = stats.contacts || 0;
      document.getElementById('adminTotalTeams').textContent = stats.teams || 0;
    }

    if (contactsRes.ok) {
      const contacts = await contactsRes.json();
      const body = document.getElementById('adminContactsBody');
      body.innerHTML = contacts.length ? contacts.map(c => `
        <tr>
          <td><strong>${escapeHtml(c.name)}</strong></td>
          <td>${escapeHtml(c.email)}</td>
          <td>${escapeHtml(c.subject)}</td>
          <td style="max-width:300px">${escapeHtml(c.message)}</td>
          <td class="muted">${new Date(c.createdAt).toLocaleDateString()}</td>
        </tr>`).join('') : `<tr><td colspan="5"><div class="empty-state"><p>No contact messages yet</p></div></td></tr>`;
    }

    if (usersRes.ok) {
      const users = await usersRes.json();
      const body = document.getElementById('adminUsersBody');
      body.innerHTML = users.length ? users.map(u => `
        <tr>
          <td><strong>${escapeHtml(u.name)}</strong></td>
          <td>${escapeHtml(u.email)}</td>
          <td>${(u.teamIds || []).length}</td>
          <td class="muted">${new Date(u.createdAt).toLocaleDateString()}</td>
        </tr>`).join('') : `<tr><td colspan="4"><div class="empty-state"><p>No users yet</p></div></td></tr>`;
    }
  } catch (err) {
    console.error('Admin panel load failed:', err);
  }
}
/* ============ CSV EXPORT ============ */
window.exportTasksToCSV = () => {
  if (!tasks.length) return toast('No tasks to export', 'error');

  const headers = ['Title', 'Description', 'Status', 'Priority', 'Due Date', 'Tags', 'Assigned To', 'Created At'];
  const rows = tasks.map(t => {
    const assigned = teamMembers.find(m => m._id === t.assignedTo || m.name === t.assignedTo);
    return [
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      t.status,
      t.priority,
      t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '',
      `"${(t.tags || []).join(', ')}"`,
      assigned ? `"${assigned.name}"` : '',
      new Date(t.createdAt || Date.now()).toLocaleDateString()
    ];
  });

  const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TaskFlow_Tasks_${new Date().toISOString().split('T')[0]}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Tasks exported successfully!', 'success');
};
/* ============ SERVICE WORKER ============ */
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
