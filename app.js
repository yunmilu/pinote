const SUPABASE_URL = 'https://rxznfjwkvoauncfjqjbl.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_8K6GfwM6Xjrre9GXs_Udew_HpiiDD1h';
const PINOTE_TABLE = 'pinote_user_data';

const supabaseClient = (window.supabase && SUPABASE_URL.startsWith('http'))
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

const EYE_OPEN_SVG = `
<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
    <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
</svg>`;

const EYE_OFF_SVG = `
<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24">
    <path stroke-linecap="round" stroke-linejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
</svg>`;

function formatRelativeTime(timestamp, fallbackText = '방금 전') {
    const ts = Number(timestamp);
    if (!ts || Number.isNaN(ts)) {
        return fallbackText || '방금 전';
    }

    const diffMs = Math.max(0, Date.now() - ts);
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return '방금 전';

    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}분 전`;

    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `${diffHour}시간 전`;

    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `${diffDay}일 전`;

    const d = new Date(ts);
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

async function syncStateToCloud(userId, email) {
    if (!supabaseClient || !userId) return false;
    try {
        const { error } = await supabaseClient
            .from(PINOTE_TABLE)
            .upsert({
                user_id: userId,
                email: email,
                settings: appState.settings,
                memos: appState.memos,
                completed_history: appState.completedHistory,
                updated_at: new Date().toISOString()
            }, { onConflict: 'user_id' });

        if (error) {
            console.warn('Supabase 저장 오류:', error);
            showToast(`DB 저장 실패: ${error.message}`);
            return false;
        }
        return true;
    } catch (err) {
        console.warn('Supabase 저장 예외:', err);
        showToast('DB 저장 중 오류가 발생했습니다.');
        return false;
    }
}

async function loadStateFromCloud(userId, email) {
    if (!supabaseClient || !userId) return false;
    try {
        const { data, error } = await supabaseClient
            .from(PINOTE_TABLE)
            .select('settings, memos, completed_history')
            .eq('user_id', userId)
            .maybeSingle();

        if (error) {
            console.warn('Supabase 조회 오류:', error);
            showToast(`DB 불러오기 실패: ${error.message}`);
            return false;
        }

        if (data) {
            if (data.settings) appState.settings = { ...appState.settings, ...data.settings };
            if (Array.isArray(data.memos)) appState.memos = data.memos;
            if (Array.isArray(data.completed_history)) appState.completedHistory = data.completed_history;
            saveState(true);
            applyTheme(appState.settings.themeMode);
            const radiusEl = document.getElementById('radiusSelect');
            if (radiusEl) radiusEl.value = appState.settings.alertRadius;
            updateRadiusLabels(appState.settings.alertRadius);
            renderAll();
            return true;
        } else {
            await syncStateToCloud(userId, email);
            return true;
        }
    } catch (err) {
        console.warn('Supabase 조회 예외:', err);
        showToast('DB 조회 중 오류가 발생했습니다.');
        return false;
    }
}

const initialJsonData = {
    settings: {
        alertRadius: 20,
        themeMode: 'system'
    },
    auth: {
        currentUserEmail: null,
        currentUserId: null,
        users: []
    },
    memos: [
        { id: 1, brand: '다이소', item: '실내화', completed: false, selected: false, createdAt: '오늘' },
        { id: 2, brand: '올리브영', item: '립밤', completed: false, selected: false, createdAt: '오늘' },
        { id: 3, brand: 'CU편의점', item: '우유 1L', completed: false, selected: false, createdAt: '어제' }
    ],
    completedHistory: [
        { id: 101, brand: '스타벅스', item: '아이스 아메리카노', completedAt: '어제 오후 3:20' }
    ]
};

let appState = null;
try {
    const saved = localStorage.getItem('pinote_app_data');
    appState = saved ? JSON.parse(saved) : JSON.parse(JSON.stringify(initialJsonData));
} catch (err) {
    appState = JSON.parse(JSON.stringify(initialJsonData));
}

if (!appState.settings) appState.settings = { alertRadius: 20, themeMode: 'system' };
if (!appState.auth) appState.auth = { currentUserEmail: null, currentUserId: null, users: [] };
if (!Array.isArray(appState.auth.users)) appState.auth.users = [];
if (!Array.isArray(appState.memos)) appState.memos = [];
if (!Array.isArray(appState.completedHistory)) appState.completedHistory = [];

let isEditMode = false;
let isMapFullscreen = false;
let authMode = 'signup';
let currentCoords = { lat: 34.8118, lng: 126.3922 };
let lastMappedCoords = { lat: 34.8118, lng: 126.3922 };
let hasInitialMapLoaded = false;
let alertedBrands = new Set();

function saveState(skipCloudSync = false) {
    try {
        localStorage.setItem('pinote_app_data', JSON.stringify(appState));
    } catch (err) {
        console.warn('로컬 저장소 저장 실패:', err);
    }

    if (!skipCloudSync && appState.auth && appState.auth.currentUserId && appState.auth.currentUserEmail) {
        syncStateToCloud(appState.auth.currentUserId, appState.auth.currentUserEmail);
    }
}

async function restoreSupabaseSession() {
    if (!supabaseClient) return;
    try {
        const { data, error } = await supabaseClient.auth.getSession();
        if (error) return;

        const session = data && data.session;
        if (session && session.user) {
            if (!appState.auth) appState.auth = { currentUserEmail: null, currentUserId: null, users: [] };
            appState.auth.currentUserEmail = session.user.email;
            appState.auth.currentUserId = session.user.id;
            renderAuthUI();
            await loadStateFromCloud(session.user.id, session.user.email);
        }
    } catch (err) {
        console.warn('세션 복구 오류:', err);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    try {
        applyTheme(appState.settings.themeMode);
        switchAuthMode(authMode);
        renderAuthUI();
        document.getElementById('radiusSelect').value = appState.settings.alertRadius;
        updateRadiusLabels(appState.settings.alertRadius);
        updateMapIframe(currentCoords.lat, currentCoords.lng, null, true);
        renderAll();
        initGeolocation();
        restoreSupabaseSession();

        // 1분마다 경과 시간 표시 자동 갱신
        setInterval(() => {
            renderMemoList();
            renderCompletedList();
        }, 60000);
    } catch (err) {
        console.error('초기화 오류:', err);
    }
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
        renderMemoList();
        renderCompletedList();
    }
});

document.addEventListener('click', (event) => {
    const menu = document.getElementById('moreDropdown');
    const btn = document.getElementById('moreMenuBtn');
    if (!menu || !btn || menu.classList.contains('hidden')) return;
    if (!menu.contains(event.target) && !btn.contains(event.target)) {
        menu.classList.add('hidden');
    }
});

function togglePasswordVisibility(inputId, btnId) {
    const input = document.getElementById(inputId);
    const btn = document.getElementById(btnId);
    if (!input) return;

    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    if (btn) {
        btn.innerHTML = isHidden ? EYE_OPEN_SVG : EYE_OFF_SVG;
        btn.setAttribute('aria-label', isHidden ? '비밀번호 숨기기' : '비밀번호 표시');
    }
}

function openForgotPasswordModal() {
    const modal = document.getElementById('forgotPasswordModal');
    const authEmail = document.getElementById('authEmailInput');
    const resetEmail = document.getElementById('resetEmailInput');
    const resetPw = document.getElementById('resetNewPwInput');
    const toggleResetBtn = document.getElementById('toggleResetPwBtn');

    if (resetEmail && authEmail && authEmail.value.trim()) {
        resetEmail.value = authEmail.value.trim();
    }
    if (resetPw) {
        resetPw.value = '';
        resetPw.type = 'password';
    }
    if (toggleResetBtn) {
        toggleResetBtn.innerHTML = EYE_OFF_SVG;
    }
    if (modal) modal.classList.remove('hidden');
}

function closeForgotPasswordModal() {
    const modal = document.getElementById('forgotPasswordModal');
    if (modal) modal.classList.add('hidden');
}

async function sendSupabaseResetEmail() {
    const emailInput = document.getElementById('resetEmailInput');
    const email = (emailInput ? emailInput.value : '').trim().toLowerCase();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('올바른 이메일 주소를 입력해 주세요.');
        if (emailInput) emailInput.focus();
        return;
    }

    if (!supabaseClient) {
        showToast('Supabase가 연결되어 있지 않습니다. 아래 "새 비밀번호로 바로 변경"을 이용해 주세요.');
        return;
    }

    try {
        const redirectTo = window.location.origin;
        const { error } = await supabaseClient.auth.resetPasswordForEmail(email, { redirectTo });
        if (error) {
            showToast(`재설정 메일 발송 실패: ${error.message}`);
            return;
        }
        showToast(`${email}로 비밀번호 재설정 메일을 보냈습니다. 메일함을 확인해 주세요.`);
        closeForgotPasswordModal();
    } catch (err) {
        showToast('재설정 메일 요청 중 오류가 발생했습니다.');
    }
}

function resetLocalOrFallbackPassword() {
    const emailInput = document.getElementById('resetEmailInput');
    const pwInput = document.getElementById('resetNewPwInput');
    const email = (emailInput ? emailInput.value : '').trim().toLowerCase();
    const newPassword = (pwInput ? pwInput.value : '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('올바른 이메일 주소를 입력해 주세요.');
        if (emailInput) emailInput.focus();
        return;
    }
    if (newPassword.length < 6) {
        showToast('새 비밀번호는 6자 이상 입력해 주세요.');
        if (pwInput) pwInput.focus();
        return;
    }

    if (!appState.auth) appState.auth = { currentUserEmail: null, currentUserId: null, users: [] };
    if (!Array.isArray(appState.auth.users)) appState.auth.users = [];

    const existingIndex = appState.auth.users.findIndex(u => u.email === email);
    if (existingIndex >= 0) {
        appState.auth.users[existingIndex].password = newPassword;
    } else {
        appState.auth.users.push({ email, password: newPassword });
    }

    saveState(true);
    closeForgotPasswordModal();
    switchAuthMode('login');
    const loginEmailEl = document.getElementById('authEmailInput');
    const loginPwEl = document.getElementById('authPasswordInput');
    if (loginEmailEl) loginEmailEl.value = email;
    if (loginPwEl) loginPwEl.value = newPassword;
    showToast(`${email}의 로컬 비밀번호가 변경되었습니다. 로그인해 보세요!`);
}

function applyTheme(mode) {
    const htmlEl = document.documentElement;
    const sysBtn = document.getElementById('themeSystemBtn');
    const lightBtn = document.getElementById('themeLightBtn');

    if (mode === 'light' || mode === 'dark') {
        htmlEl.classList.remove('dark');
    } else {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (prefersDark) htmlEl.classList.add('dark');
        else htmlEl.classList.remove('dark');
    }

    if (sysBtn && lightBtn) {
        if (mode === 'light' || mode === 'dark') {
            lightBtn.className = 'p-4 rounded-2xl border-2 border-[#667700] bg-[#667700]/10 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm';
            sysBtn.className = 'p-4 rounded-2xl border-2 border-gray-200 dark:border-neutral-700 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm opacity-70';
        } else {
            sysBtn.className = 'p-4 rounded-2xl border-2 border-[#667700] dark:border-[#9bb300] bg-[#667700]/10 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm';
            lightBtn.className = 'p-4 rounded-2xl border-2 border-gray-200 dark:border-neutral-700 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm opacity-70';
        }
    }
}

function setThemeMode(mode) {
    appState.settings.themeMode = mode;
    saveState();
    applyTheme(mode);
    showToast(mode === 'light' ? '라이트 모드가 적용되었습니다.' : '시스템 모드가 적용되었습니다.');
}

if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (appState.settings.themeMode === 'system') applyTheme('system');
    });
}

function switchAuthMode(mode) {
    authMode = mode;
    const signupBtn = document.getElementById('authModeSignupBtn');
    const loginBtn = document.getElementById('authModeLoginBtn');
    const submitBtn = document.getElementById('authSubmitBtn');
    const pwLabel = document.getElementById('authPasswordLabel');
    const pwInput = document.getElementById('authPasswordInput');
    const helperText = document.getElementById('authHelperText');

    if (mode === 'signup') {
        signupBtn.className = 'py-2 rounded-lg bg-[#667700] dark:bg-[#9bb300] text-white transition';
        loginBtn.className = 'py-2 rounded-lg text-gray-500 dark:text-gray-400 transition';
        submitBtn.textContent = '이메일로 회원가입';
        if (pwLabel) pwLabel.textContent = '비밀번호 설정';
        pwInput.placeholder = '6자 이상 비밀번호를 입력하세요';
        helperText.textContent = '이메일과 비밀번호를 입력해 새 계정을 등록하세요.';
    } else {
        loginBtn.className = 'py-2 rounded-lg bg-[#667700] dark:bg-[#9bb300] text-white transition';
        signupBtn.className = 'py-2 rounded-lg text-gray-500 dark:text-gray-400 transition';
        submitBtn.textContent = '로그인';
        if (pwLabel) pwLabel.textContent = '비밀번호';
        pwInput.placeholder = '비밀번호를 입력하세요';
        helperText.textContent = '가입한 이메일과 비밀번호로 로그인하세요.';
    }
}

async function submitAuthForm(event) {
    if (event) event.preventDefault();

    const emailInput = document.getElementById('authEmailInput');
    const pwInput = document.getElementById('authPasswordInput');
    const email = (emailInput.value || '').trim().toLowerCase();
    const password = (pwInput.value || '').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showToast('올바른 이메일 주소를 입력해 주세요.');
        emailInput.focus();
        return;
    }
    if (password.length < 6) {
        showToast('비밀번호는 6자 이상으로 입력해 주세요.');
        pwInput.focus();
        return;
    }

    if (!appState.auth) {
        appState.auth = { currentUserEmail: null, currentUserId: null, users: [] };
    }
    if (!Array.isArray(appState.auth.users)) {
        appState.auth.users = [];
    }

    if (supabaseClient) {
        if (authMode === 'signup') {
            const { data, error } = await supabaseClient.auth.signUp({ email, password });
            if (error) {
                showToast(`회원가입 실패: ${error.message}`);
                return;
            }
            const user = data.user;
            appState.auth.currentUserEmail = email;
            appState.auth.currentUserId = user ? user.id : null;
            emailInput.value = '';
            pwInput.value = '';

            if (user && data.session) {
                const synced = await syncStateToCloud(user.id, email);
                saveState(true);
                renderAuthUI();
                showToast(synced ? `${email} 회원가입 및 DB 저장 완료!` : `${email} 가입 완료(로컬 저장됨)`);
            } else {
                saveState(true);
                renderAuthUI();
                showToast('가입 완료! 이메일 인증 설정이 켜져 있다면 메일을 확인해 주세요.');
            }
            return;
        } else {
            const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) {
                showToast(`로그인 실패: ${error.message}`);
                return;
            }
            const user = data.user;
            appState.auth.currentUserEmail = user.email || email;
            appState.auth.currentUserId = user.id;
            emailInput.value = '';
            pwInput.value = '';
            await loadStateFromCloud(user.id, appState.auth.currentUserEmail);
            saveState(true);
            renderAuthUI();
            showToast(`${appState.auth.currentUserEmail} 님 로그인되었습니다!`);
            return;
        }
    }

    if (authMode === 'signup') {
        const exists = appState.auth.users.some(u => u.email === email);
        if (exists) {
            showToast('이미 등록된 이메일입니다. 로그인 또는 비밀번호 재설정을 이용해 주세요.');
            return;
        }
        appState.auth.users.push({ email, password });
        appState.auth.currentUserEmail = email;
        appState.auth.currentUserId = `local_${Date.now()}`;
        emailInput.value = '';
        pwInput.value = '';
        saveState(true);
        renderAuthUI();
        showToast(`${email} 로컬 계정으로 회원가입되었습니다!`);
    } else {
        const matched = appState.auth.users.find(u => u.email === email && u.password === password);
        if (!matched) {
            showToast('이메일 또는 비밀번호가 일치하지 않습니다.');
            return;
        }
        appState.auth.currentUserEmail = matched.email;
        appState.auth.currentUserId = `local_${matched.email}`;
        emailInput.value = '';
        pwInput.value = '';
        saveState(true);
        renderAuthUI();
        showToast(`${matched.email} 님 로그인되었습니다!`);
    }
}

async function logoutAccount() {
    try {
        if (supabaseClient) {
            await supabaseClient.auth.signOut();
        }
    } catch (err) {
        console.warn('Supabase 로그아웃 오류:', err);
    }

    if (appState.auth) {
        appState.auth.currentUserEmail = null;
        appState.auth.currentUserId = null;
    }
    saveState(true);
    renderAuthUI();
    showToast('로그아웃되었습니다.');
}

function renderAuthUI() {
    const loggedOutView = document.getElementById('authLoggedOutView');
    const loggedInView = document.getElementById('authLoggedInView');
    const profileName = document.getElementById('profileName');
    const profileSubText = document.getElementById('profileSubText');
    const profileAvatar = document.getElementById('profileAvatar');
    const loggedInEmailText = document.getElementById('loggedInEmailText');

    if (!loggedOutView || !loggedInView) return;

    const currentEmail = appState.auth && appState.auth.currentUserEmail;
    if (currentEmail) {
        loggedOutView.classList.add('hidden');
        loggedInView.classList.remove('hidden');
        loggedInEmailText.textContent = currentEmail;
        profileName.textContent = currentEmail.split('@')[0];
        profileSubText.textContent = currentEmail;
        profileAvatar.textContent = currentEmail.charAt(0).toUpperCase();
    } else {
        loggedOutView.classList.remove('hidden');
        loggedInView.classList.add('hidden');
        profileName.textContent = 'pinote 게스트';
        profileSubText.textContent = '이메일로 회원가입하거나 로그인해 보세요';
        profileAvatar.textContent = 'P';
    }
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(sec => sec.classList.add('hidden'));
    const target = document.getElementById(`tab-${tabName}`);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('text-[#667700]', 'dark:text-[#9bb300]', 'font-bold');
        btn.classList.add('text-gray-400', 'font-medium');
    });
    const activeBtn = document.getElementById(`nav-${tabName}`);
    if (activeBtn) {
        activeBtn.classList.remove('text-gray-400', 'font-medium');
        activeBtn.classList.add('text-[#667700]', 'dark:text-[#9bb300]', 'font-bold');
    }

    const dropdown = document.getElementById('moreDropdown');
    if (dropdown) dropdown.classList.add('hidden');
    renderAll();
}

function hasSignificantLocationChange(lat, lng, thresholdDeg = 0.0005) {
    if (!hasInitialMapLoaded) return true;
    const dLat = Math.abs(lat - lastMappedCoords.lat);
    const dLng = Math.abs(lng - lastMappedCoords.lng);
    return dLat >= thresholdDeg || dLng >= thresholdDeg;
}

function updateMapIframe(lat, lng, queryOverride = null, force = false) {
    const iframe = document.getElementById('googleMapFrame');
    if (!iframe) return;

    if (!force && !queryOverride && !hasSignificantLocationChange(lat, lng)) {
        return;
    }

    const query = queryOverride ? encodeURIComponent(queryOverride) : `${lat},${lng}`;
    const nextSrc = `https://maps.google.com/maps?q=${query}&z=16&output=embed`;
    if (iframe.getAttribute('src') !== nextSrc) {
        iframe.src = nextSrc;
    }
    if (!queryOverride) {
        lastMappedCoords = { lat, lng };
    }
    hasInitialMapLoaded = true;
}

function openExternalGoogleMap() {
    const url = `https://www.google.com/maps/search/?api=1&query=${currentCoords.lat},${currentCoords.lng}`;
    window.open(url, '_blank', 'noopener,noreferrer');
}

function toggleMapFullscreen() {
    const wrapper = document.getElementById('mapCardWrapper');
    const label = document.getElementById('fullscreenLabel');
    const icon = document.getElementById('fullscreenIcon');
    if (!wrapper) return;

    isMapFullscreen = !isMapFullscreen;
    if (isMapFullscreen) {
        wrapper.classList.add('is-fullscreen');
        if (label) label.textContent = '닫기';
        if (icon) icon.textContent = '✕';
    } else {
        wrapper.classList.remove('is-fullscreen');
        if (label) label.textContent = '전체화면';
        if (icon) icon.textContent = '⛶';
    }
}

function recenterMap() {
    updateMapIframe(currentCoords.lat, currentCoords.lng, null, true);
    showToast('현재 위치로 지도를 맞췄습니다.');
}

function updateRadiusLabels(radius) {
    const mapBadge = document.getElementById('mapBadgeRadius');
    const simLabel = document.getElementById('simRadiusLabel');
    const circle = document.getElementById('radiusCircleEl');
    if (mapBadge) mapBadge.textContent = radius;
    if (simLabel) simLabel.textContent = radius;
    if (circle) {
        const size = Math.min(140, Math.max(52, 48 + Number(radius) * 0.4));
        circle.style.width = `${size}px`;
        circle.style.height = `${size}px`;
    }
}

function renderAll() {
    renderMemoList();
    renderPlacesList();
    renderCompletedList();
}

function renderMemoList() {
    const container = document.getElementById('memoListContainer');
    if (!container) return;
    const activeMemos = appState.memos.filter(m => !m.completed);

    if (activeMemos.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 text-gray-400 text-sm border border-dashed border-gray-200 dark:border-neutral-800 rounded-2xl">
                등록된 메모가 없습니다.<br>상단 <b>+</b> 버튼으로 위치 메모를 추가해 보세요!
            </div>`;
        return;
    }

    container.innerHTML = activeMemos.map(memo => {
        const timeText = formatRelativeTime(memo.createdAtTimestamp, memo.createdAt);
        return `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-800/40 transition">
            <div class="flex items-center gap-3 min-w-0 flex-1">
                <input type="checkbox" class="custom-checkbox" ${memo.selected ? 'checked' : ''} onchange="toggleMemoCheck(${memo.id})">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-bold px-2 py-0.5 rounded-md bg-[#667700]/15 dark:bg-[#9bb300]/20 text-[#667700] dark:text-[#b4d100] shrink-0">${escapeHtml(memo.brand)}</span>
                        <span class="text-xs text-gray-400">${escapeHtml(timeText)}</span>
                    </div>
                    <p class="font-semibold text-sm mt-1 truncate ${memo.selected ? 'line-through text-gray-400' : ''}">${escapeHtml(memo.item)}</p>
                </div>
            </div>
            ${isEditMode ? `
                <button type="button" onclick="deleteSingleMemo(${memo.id})" class="ml-2 px-2.5 py-1.5 rounded-lg bg-red-500/10 text-red-500 text-xs font-bold hover:bg-red-500/20">
                    삭제
                </button>` : ''}
        </div>`;
    }).join('');
}

function toggleMemoCheck(id) {
    const memo = appState.memos.find(m => m.id === id);
    if (!memo) return;
    memo.selected = !memo.selected;
    if (memo.selected) {
        const now = Date.now();
        memo.completed = true;
        appState.completedHistory.unshift({
            id: now,
            brand: memo.brand,
            item: memo.item,
            completedAt: '방금 전',
            completedAtTimestamp: now
        });
        showToast(`'${memo.brand} - ${memo.item}' 완료 목록으로 이동됨`);
    }
    saveState();
    renderAll();
}

function toggleMoreMenu() {
    const menu = document.getElementById('moreDropdown');
    if (menu) menu.classList.toggle('hidden');
}

function checkAllMemos() {
    const active = appState.memos.filter(m => !m.completed);
    if (active.length === 0) {
        showToast('완료할 메모가 없습니다.');
        document.getElementById('moreDropdown').classList.add('hidden');
        return;
    }
    const now = Date.now();
    active.forEach((m, idx) => {
        m.selected = true;
        m.completed = true;
        appState.completedHistory.unshift({
            id: now + idx,
            brand: m.brand,
            item: m.item,
            completedAt: '방금 전',
            completedAtTimestamp: now
        });
    });
    saveState();
    document.getElementById('moreDropdown').classList.add('hidden');
    renderAll();
    showToast('모든 메모를 완료 처리했습니다.');
}

function copyAllMemos() {
    const active = appState.memos.filter(m => !m.completed);
    if (active.length === 0) {
        showToast('복사할 메모가 없습니다.');
        document.getElementById('moreDropdown').classList.add('hidden');
        return;
    }
    const text = active.map(m => `[${m.brand}] ${m.item}`).join('\n');
    const temp = document.createElement('textarea');
    temp.value = text;
    document.body.appendChild(temp);
    temp.select();
    try {
        document.execCommand('copy');
        showToast('메모 리스트가 복사되었습니다.');
    } catch (err) {
        showToast('복사에 실패했습니다.');
    }
    document.body.removeChild(temp);
    document.getElementById('moreDropdown').classList.add('hidden');
}

function deleteSelectedOrAll() {
    const dropdown = document.getElementById('moreDropdown');
    if (dropdown) dropdown.classList.add('hidden');

    const activeMemos = appState.memos.filter(m => !m.completed);
    if (activeMemos.length === 0) {
        showToast('삭제할 메모가 없습니다.');
        return;
    }

    const selectedMemos = activeMemos.filter(m => m.selected);
    if (selectedMemos.length > 0) {
        const selectedIds = new Set(selectedMemos.map(m => m.id));
        appState.memos = appState.memos.filter(m => !selectedIds.has(m.id));
        saveState();
        renderAll();
        showToast(`선택한 메모 ${selectedMemos.length}개가 삭제되었습니다.`);
        return;
    }

    appState.memos = appState.memos.filter(m => m.completed);
    saveState();
    renderAll();
    showToast('현재 목록의 메모가 모두 삭제되었습니다.');
}

function toggleEditMode() {
    isEditMode = !isEditMode;
    const btn = document.getElementById('editModeBtn');
    const text = document.getElementById('editModeText');
    if (isEditMode) {
        btn.classList.add('bg-[#667700]', 'dark:bg-[#9bb300]', 'text-white');
        text.textContent = '편집 완료';
    } else {
        btn.classList.remove('bg-[#667700]', 'dark:bg-[#9bb300]', 'text-white');
        text.textContent = '목록 편집';
    }
    renderMemoList();
}

function deleteSingleMemo(id) {
    const beforeLen = appState.memos.length;
    appState.memos = appState.memos.filter(m => m.id !== id);
    if (appState.memos.length === beforeLen) return;
    saveState();
    renderAll();
    showToast('메모가 삭제되었습니다.');
}

function updateAlertRadius(val) {
    const radius = Number(val) || 20;
    appState.settings.alertRadius = radius;
    saveState();
    updateRadiusLabels(radius);
    alertedBrands.clear();
    showToast(`알람 범위가 ${radius}m 이내로 설정되었습니다.`);
}

function renderPlacesList() {
    const container = document.getElementById('placesListContainer');
    if (!container) return;
    const activeMemos = appState.memos.filter(m => !m.completed);
    const brandMap = {};

    activeMemos.forEach(m => {
        if (!brandMap[m.brand]) brandMap[m.brand] = [];
        brandMap[m.brand].push(m.item);
    });

    const brands = Object.keys(brandMap);
    if (brands.length === 0) {
        container.innerHTML = `<div class="text-center py-10 text-gray-400 text-sm">등록된 브랜드 장소가 없습니다.</div>`;
        return;
    }

    container.innerHTML = brands.map(brand => `
        <div onclick="focusBrandOnMap('${escapeAttr(brand)}')" class="cursor-pointer p-4 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-800/40 hover:border-[#667700] dark:hover:border-[#9bb300] transition">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">🏪</span>
                    <div>
                        <h3 class="font-bold text-base">${escapeHtml(brand)}</h3>
                        <p class="text-xs text-gray-500 dark:text-gray-400 mt-0.5">구매 예정: ${escapeHtml(brandMap[brand].join(', '))}</p>
                    </div>
                </div>
                <span class="text-xs font-bold text-[#667700] dark:text-[#9bb300]">반경 ${appState.settings.alertRadius}m</span>
            </div>
        </div>`).join('');
}

function focusBrandOnMap(brand) {
    switchTab('home');
    updateMapIframe(currentCoords.lat, currentCoords.lng, `${brand}`, true);
    showToast(`지도에서 '${brand}' 위치를 검색했습니다.`);
}

function renderCompletedList() {
    const container = document.getElementById('completedListContainer');
    if (!container) return;
    if (appState.completedHistory.length === 0) {
        container.innerHTML = `<div class="text-center py-10 text-gray-400 text-sm">아직 완료된 구매 내역이 없습니다.</div>`;
        return;
    }

    container.innerHTML = appState.completedHistory.map(item => {
        const timeText = formatRelativeTime(item.completedAtTimestamp, item.completedAt);
        return `
        <div class="p-3.5 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-gray-50 dark:bg-neutral-800/30 flex items-center justify-between">
            <div>
                <span class="text-xs font-bold text-[#667700] dark:text-[#b4d100]">${escapeHtml(item.brand)}</span>
                <p class="font-semibold text-sm line-through text-gray-500 dark:text-gray-400">${escapeHtml(item.item)}</p>
            </div>
            <span class="text-xs text-gray-400">${escapeHtml(timeText)}</span>
        </div>`;
    }).join('');
}

function clearCompletedMemos() {
    appState.completedHistory = [];
    saveState();
    renderCompletedList();
    showToast('완료 기록이 비워졌습니다.');
}

function openAddModal() {
    document.getElementById('addMemoModal').classList.remove('hidden');
    document.getElementById('inputBrand').focus();
}

function closeAddModal() {
    document.getElementById('addMemoModal').classList.add('hidden');
    document.getElementById('inputBrand').value = '';
    document.getElementById('inputItem').value = '';
}

function saveNewMemo() {
    const brand = document.getElementById('inputBrand').value.trim();
    const item = document.getElementById('inputItem').value.trim();
    const useCurrentLocEl = document.getElementById('inputUseCurrentLoc');
    const useCurrentLoc = useCurrentLocEl ? useCurrentLocEl.checked : true;

    if (!brand) {
        showToast('브랜드 / 가게 이름을 입력해 주세요.');
        return;
    }
    if (!item) {
        showToast('살 물건을 입력해 주세요.');
        return;
    }

    const now = Date.now();
    const newMemo = {
        id: now,
        brand,
        item,
        completed: false,
        selected: false,
        createdAt: '방금 전',
        createdAtTimestamp: now
    };

    if (useCurrentLoc && currentCoords) {
        newMemo.lat = currentCoords.lat;
        newMemo.lng = currentCoords.lng;
        const alertKey = `${brand}_${newMemo.lat.toFixed(4)}_${newMemo.lng.toFixed(4)}`;
        alertedBrands.add(alertKey);
    }

    appState.memos.unshift(newMemo);

    saveState();
    closeAddModal();
    renderAll();
    showToast(newMemo.lat ? `'${brand}' 위치 메모가 등록되었습니다!` : `'${brand}' 메모가 추가되었습니다!`);
}

function getDistanceMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function checkProximityAlerts(lat, lng) {
    const radius = Number(appState.settings.alertRadius) || 20;
    const activeMemos = appState.memos.filter(
        (m) => !m.completed && typeof m.lat === 'number' && typeof m.lng === 'number'
    );

    const nearbyByBrand = {};

    activeMemos.forEach((memo) => {
        const dist = getDistanceMeters(lat, lng, memo.lat, memo.lng);
        const alertKey = `${memo.brand}_${memo.lat.toFixed(4)}_${memo.lng.toFixed(4)}`;

        if (dist <= radius) {
            if (!alertedBrands.has(alertKey)) {
                if (!nearbyByBrand[memo.brand]) {
                    nearbyByBrand[memo.brand] = { items: [], key: alertKey, dist: Math.round(dist) };
                }
                nearbyByBrand[memo.brand].items.push(memo.item);
            }
        } else if (dist > radius * 1.5) {
            alertedBrands.delete(alertKey);
        }
    });

    Object.keys(nearbyByBrand).forEach((brand) => {
        const info = nearbyByBrand[brand];
        alertedBrands.add(info.key);
        triggerProximityAlert(brand, `${info.items.join(', ')} (약 ${info.dist}m 이내)`);
    });
}

function playAlertBeep() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
    } catch (err) {
        // 오디오 차단 환경 무시
    }
}

function initGeolocation() {
    const locText = document.getElementById('currentLocationText');
    if (!navigator.geolocation) {
        if (locText) locText.textContent = '목포시 석현동 부근 (기본 위치)';
        return;
    }

    navigator.geolocation.watchPosition(
        (pos) => {
            currentCoords = {
                lat: pos.coords.latitude,
                lng: pos.coords.longitude
            };
            if (locText) {
                locText.textContent = `현위치 (${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)})`;
            }
            updateMapIframe(currentCoords.lat, currentCoords.lng);
            checkProximityAlerts(currentCoords.lat, currentCoords.lng);
        },
        () => {
            if (locText) {
                locText.textContent = '목포시 석현동 부근 (기본 위치)';
            }
            updateMapIframe(currentCoords.lat, currentCoords.lng, null, true);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
}

function triggerVibrationPattern() {
    try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([200, 100, 200, 100, 300]);
        }
    } catch (err) {
        // 진동 미지원 환경 무시
    }
}

function simulatePassingStore() {
    const activeMemos = appState.memos.filter(m => !m.completed);
    if (activeMemos.length === 0) {
        showToast('알람을 테스트할 미완료 메모가 없습니다.');
        return;
    }
    const target = activeMemos[0];
    const sameBrandItems = activeMemos.filter(m => m.brand === target.brand).map(m => m.item);
    triggerProximityAlert(target.brand, sameBrandItems.join(', '));
}

function triggerProximityAlert(brand, itemsText) {
    const banner = document.getElementById('gpsAlertBanner');
    document.getElementById('alertRadiusText').textContent = appState.settings.alertRadius;
    document.getElementById('alertTitle').textContent = `${brand} 근처입니다!`;
    document.getElementById('alertItems').textContent = `구매할 물건: ${itemsText}`;
    banner.classList.remove('hidden');
    triggerVibrationPattern();
    playAlertBeep();
}

function closeGpsAlert() {
    document.getElementById('gpsAlertBanner').classList.add('hidden');
}

function showToast(msg) {
    const toast = document.getElementById('toastMsg');
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(window.__toastTimer);
    window.__toastTimer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 2400);
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
    return String(str).replace(/'/g, "\\'");
}
