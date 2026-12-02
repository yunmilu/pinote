// 초기 데이터
const initialJsonData = {
    settings: {
        alertRadius: 20,
        themeMode: 'system' // 'system' 또는 'dark'
    },
    memos: [
        { id: 1, brand: '다이소', item: '실내화', completed: false, createdAt: '2026-12-02' },
        { id: 2, brand: '올리브영', item: '수분크림, 립밤', completed: false, createdAt: '2026-12-02' },
        { id: 3, brand: 'CU편의점', item: '우유 1L', completed: true, createdAt: '2026-12-01' }
    ]
};

let appState = JSON.parse(localStorage.getItem('pinote_preview_data')) || initialJsonData;
let isEditMode = false;
let isMapFullscreen = false;
let currentCoords = { lat: 34.8118, lng: 126.3922 }; // 기본 좌표 (목포 석현동 부근)
let alertedBrands = new Set();

function saveState() {
    localStorage.setItem('pinote_preview_data', JSON.stringify(appState));
}

// 페이지 로드 초기화
window.addEventListener('DOMContentLoaded', () => {
    try {
        applyTheme(appState.settings.themeMode);
        document.getElementById('radiusSelect').value = appState.settings.alertRadius;
        document.getElementById('simRadiusLabel').textContent = appState.settings.alertRadius;
        document.getElementById('mapBadgeRadius').textContent = appState.settings.alertRadius;
        updateRadiusCircleVisual(appState.settings.alertRadius);
        updateGoogleMapFrame(currentCoords.lat, currentCoords.lng);
        renderAll();
        startGeolocation();
    } catch (err) {
        console.error('초기화 오류:', err);
    }
});

// 현재 좌표 또는 검색어에 맞춰 현위치 지도 화면 갱신
function updateGoogleMapFrame(lat, lng, queryText = '') {
    const iframe = document.getElementById('googleMapFrame');
    if (!iframe) return;
    const targetQuery = queryText
        ? encodeURIComponent(queryText)
        : `${Number(lat)},${Number(lng)}`;
    iframe.src = `https://maps.google.com/maps?q=${targetQuery}&z=16&output=embed`;
}

// Google 지도 웹/앱으로 바로 이동
function openExternalGoogleMap(queryText = '') {
    const query = queryText
        ? encodeURIComponent(queryText)
        : `${currentCoords.lat},${currentCoords.lng}`;
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    window.open(url, '_blank', 'noopener,noreferrer');
}

// 지도 전체화면 토글 (모바일 화면 꽉 채우기)
function toggleMapFullscreen() {
    isMapFullscreen = !isMapFullscreen;
    const wrapper = document.getElementById('mapCardWrapper');
    const icon = document.getElementById('fullscreenIcon');
    const label = document.getElementById('fullscreenLabel');

    if (isMapFullscreen) {
        wrapper.classList.add('is-fullscreen');
        document.body.style.overflow = 'hidden';
        icon.textContent = '✕';
        label.textContent = '닫기';
    } else {
        wrapper.classList.remove('is-fullscreen');
        document.body.style.overflow = '';
        icon.textContent = '⛶';
        label.textContent = '전체화면';
    }
}

// 알람 반경(20m~200m)에 따른 원 크기 시각화 업데이트
function updateRadiusCircleVisual(radiusMeters) {
    const circle = document.getElementById('radiusCircleEl');
    if (!circle) return;
    const pxSize = Math.min(180, Math.max(64, 56 + (radiusMeters * 0.65)));
    circle.style.width = `${pxSize}px`;
    circle.style.height = `${pxSize}px`;
}

// 실시간 GPS 추적 시작
function startGeolocation() {
    const locText = document.getElementById('currentLocationText');
    if ('geolocation' in navigator) {
        navigator.geolocation.watchPosition(
            (position) => {
                currentCoords = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                locText.textContent = `목포시 석현동 부근 (${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)})`;
                updateGoogleMapFrame(currentCoords.lat, currentCoords.lng);
            },
            () => {
                locText.textContent = `목포시 석현동 부근 (${currentCoords.lat.toFixed(4)}, ${currentCoords.lng.toFixed(4)})`;
            },
            { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
        );
    } else {
        locText.textContent = '위치 서비스를 지원하지 않음';
    }
}

function recenterMap() {
    updateGoogleMapFrame(currentCoords.lat, currentCoords.lng);
    updateRadiusCircleVisual(appState.settings.alertRadius);
    showToast('현재 내 위치 기준으로 지도를 맞췄습니다.');
}

// 알람 배너 띄우기
function triggerGpsAlert(brand, items, storeDetailName = '') {
    document.getElementById('alertRadiusText').textContent = appState.settings.alertRadius;
    document.getElementById('alertTitle').textContent = storeDetailName
        ? `'${storeDetailName}' 근처입니다!`
        : `'${brand}' 매장 근처입니다!`;
    document.getElementById('alertItems').textContent = `구매할 물건: ${items}`;
    document.getElementById('gpsAlertBanner').classList.remove('hidden');

    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

function closeGpsAlert() {
    document.getElementById('gpsAlertBanner').classList.add('hidden');
}

// 화면 렌더링
function renderAll() {
    renderHomeList();
    renderPlacesList();
    renderCompletedList();
}

function renderHomeList() {
    const container = document.getElementById('memoListContainer');
    const activeMemos = appState.memos.filter(m => !m.completed);

    if (activeMemos.length === 0) {
        container.innerHTML = `
            <div class="text-center py-10 opacity-60">
                <p class="text-2xl mb-1.5">📝</p>
                <p class="text-sm font-medium">등록된 쇼핑 메모가 없습니다.</p>
                <p class="text-xs mt-1">우측 상단 + 버튼을 눌러 브랜드와 살 물건을 적어보세요!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = activeMemos.map(memo => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-800/40 transition">
            <label class="flex items-center gap-3 cursor-pointer flex-1">
                <input type="checkbox" class="custom-checkbox" onchange="toggleMemoComplete(${memo.id})">
                <div>
                    <span class="inline-block text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#667700] dark:bg-[#9bb300] text-white mb-0.5">
                        ${escapeHtml(memo.brand)}
                    </span>
                    <p class="text-sm font-medium text-gray-900 dark:text-gray-100">${escapeHtml(memo.item)}</p>
                </div>
            </label>
            ${isEditMode ? `
                <button type="button" onclick="deleteSingleMemo(${memo.id})" class="ml-2 px-2.5 py-1.5 rounded-lg bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 text-xs font-bold">
                    삭제
                </button>
            ` : ''}
        </div>
    `).join('');
}

function renderPlacesList() {
    const container = document.getElementById('placesListContainer');
    const activeMemos = appState.memos.filter(m => !m.completed);
    const brandGroups = {};
    activeMemos.forEach(m => {
        if (!brandGroups[m.brand]) brandGroups[m.brand] = [];
        brandGroups[m.brand].push(m.item);
    });

    const brands = Object.keys(brandGroups);
    if (brands.length === 0) {
        container.innerHTML = `<p class="text-center text-sm opacity-60 py-10">현재 알림 대기 중인 브랜드가 없습니다.</p>`;
        return;
    }

    container.innerHTML = brands.map(brand => `
        <div onclick="focusBrandOnMap('${escapeHtml(brand)}')" class="p-4 rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-800/40 flex items-center justify-between cursor-pointer hover:border-[#667700] dark:hover:border-[#9bb300] transition">
            <div>
                <div class="flex items-center gap-2">
                    <span class="text-lg">🏪</span>
                    <h3 class="font-bold text-base">${escapeHtml(brand)}</h3>
                </div>
                <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">대기 품목: ${escapeHtml(brandGroups[brand].join(', '))}</p>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-[#667700] dark:bg-[#9bb300] text-white">
                지도 열기 ↗
            </span>
        </div>
    `).join('');
}

function focusBrandOnMap(brand) {
    updateGoogleMapFrame(currentCoords.lat, currentCoords.lng, `${brand} 석현동`);
    openExternalGoogleMap(`${brand} 석현동`);
    showToast(`Google 지도에서 '${brand}' 위치를 엽니다.`);
}

function renderCompletedList() {
    const container = document.getElementById('completedListContainer');
    const completedMemos = appState.memos.filter(m => m.completed);

    if (completedMemos.length === 0) {
        container.innerHTML = `<p class="text-center text-sm opacity-60 py-10">아직 구매 완료된 항목이 없습니다.</p>`;
        return;
    }

    container.innerHTML = completedMemos.map(memo => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border border-gray-200 dark:border-neutral-800 opacity-75">
            <label class="flex items-center gap-3 cursor-pointer flex-1">
                <input type="checkbox" checked class="custom-checkbox" onchange="toggleMemoComplete(${memo.id})">
                <div>
                    <span class="text-xs font-bold text-gray-500 dark:text-gray-400">${escapeHtml(memo.brand)}</span>
                    <p class="text-sm line-through text-gray-400">${escapeHtml(memo.item)}</p>
                </div>
            </label>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-gray-200 dark:bg-neutral-700 text-gray-600 dark:text-gray-300">구매완료</span>
        </div>
    `).join('');
}

function toggleMemoComplete(id) {
    const memo = appState.memos.find(m => m.id === id);
    if (memo) {
        memo.completed = !memo.completed;
        saveState();
        renderAll();
        showToast(memo.completed ? `'${memo.item}' 구매 완료 처리!` : `'${memo.item}' 리스트로 복원됨`);
    }
}

// 새 메모 모달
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

    if (!brand || !item) {
        showToast('브랜드 이름과 살 물건을 모두 입력해 주세요.');
        return;
    }

    appState.memos.unshift({
        id: Date.now(),
        brand: brand,
        item: item,
        completed: false,
        createdAt: new Date().toISOString().split('T')[0]
    });

    saveState();
    renderAll();
    closeAddModal();
    showToast(`'${brand} - ${item}' 등록 완료!`);
}

// 점 세개(...) 메뉴
function toggleMoreMenu() {
    document.getElementById('moreDropdown').classList.toggle('hidden');
}

document.addEventListener('click', (e) => {
    const btn = document.getElementById('moreMenuBtn');
    const menu = document.getElementById('moreDropdown');
    if (btn && menu && !btn.contains(e.target) && !menu.contains(e.target)) {
        menu.classList.add('hidden');
    }
});

function checkAllMemos() {
    appState.memos.forEach(m => { if (!m.completed) m.completed = true; });
    saveState();
    renderAll();
    toggleMoreMenu();
    showToast('모든 항목을 구매 완료 처리했습니다.');
}

function copyAllMemos() {
    const activeMemos = appState.memos.filter(m => !m.completed);
    if (activeMemos.length === 0) {
        showToast('복사할 메모가 없습니다.');
        toggleMoreMenu();
        return;
    }
    const text = activeMemos.map(m => `[${m.brand}] ${m.item}`).join('\n');
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    toggleMoreMenu();
    showToast('리스트가 복사되었습니다!');
}

function deleteSelectedOrAll() {
    appState.memos = appState.memos.filter(m => m.completed);
    saveState();
    renderAll();
    toggleMoreMenu();
    showToast('리스트의 메모가 모두 삭제되었습니다.');
}

// 목록 편집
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
    renderHomeList();
}

function deleteSingleMemo(id) {
    appState.memos = appState.memos.filter(m => m.id !== id);
    saveState();
    renderAll();
    showToast('메모가 삭제되었습니다.');
}

function clearCompletedMemos() {
    appState.memos = appState.memos.filter(m => !m.completed);
    saveState();
    renderAll();
    showToast('완료 기록을 모두 비웠습니다.');
}

// 알람 범위 업데이트 (지도 원 반경도 즉시 연동)
function updateAlertRadius(val) {
    const num = parseInt(val, 10);
    appState.settings.alertRadius = num;
    document.getElementById('simRadiusLabel').textContent = num;
    document.getElementById('mapBadgeRadius').textContent = num;
    updateRadiusCircleVisual(num);
    alertedBrands.clear();
    saveState();
    renderPlacesList();
    showToast(`알람 반경이 ${num}m 이내로 변경되었습니다.`);
}

// 시뮬레이션 테스트
function simulatePassingStore() {
    const activeMemos = appState.memos.filter(m => !m.completed);
    if (activeMemos.length === 0) {
        showToast('먼저 메모를 추가해 주세요!');
        return;
    }
    const targetBrand = activeMemos[0].brand;
    const items = activeMemos.filter(m => m.brand === targetBrand).map(m => m.item).join(', ');
    triggerGpsAlert(targetBrand, items);
}

// 하단 탭 전환
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('text-[#667700]', 'dark:text-[#9bb300]', 'font-bold');
        btn.classList.add('text-gray-400', 'font-medium');
    });

    const activeNav = document.getElementById(`nav-${tabName}`);
    activeNav.classList.remove('text-gray-400', 'font-medium');
    activeNav.classList.add('text-[#667700]', 'dark:text-[#9bb300]', 'font-bold');
}

// 다크모드 & 시스템모드 적용
function setThemeMode(mode) {
    appState.settings.themeMode = mode;
    saveState();
    applyTheme(mode);
    showToast(mode === 'dark' ? '다크 모드가 적용되었습니다.' : '시스템 모드가 적용되었습니다.');
}

function applyTheme(mode) {
    const htmlEl = document.documentElement;
    const sysBtn = document.getElementById('themeSystemBtn');
    const darkBtn = document.getElementById('themeDarkBtn');

    const isDark = mode === 'dark'
        ? true
        : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

    if (isDark) {
        htmlEl.classList.add('dark');
    } else {
        htmlEl.classList.remove('dark');
    }

    if (mode === 'dark') {
        darkBtn.className = 'p-4 rounded-2xl border-2 border-[#9bb300] bg-[#9bb300]/15 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm';
        sysBtn.className = 'p-4 rounded-2xl border-2 border-gray-200 dark:border-neutral-700 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm opacity-70';
    } else {
        sysBtn.className = 'p-4 rounded-2xl border-2 border-[#667700] dark:border-[#9bb300] bg-[#667700]/10 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm';
        darkBtn.className = 'p-4 rounded-2xl border-2 border-gray-200 dark:border-neutral-700 flex flex-col items-center justify-center gap-1.5 transition font-bold text-sm opacity-70';
    }
}

function showToast(msg) {
    const toast = document.getElementById('toastMsg');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 2500);
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
