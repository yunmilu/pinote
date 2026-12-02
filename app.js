// 초기 JSON 데이터 구조 (브랜드 단위 메모 샘플)
const initialJsonData = {
    settings: {
        alertRadius: 20, // 기본 알람 반경 20m
        themeMode: 'system' // 'system' 또는 'dark'
    },
    memos: [
        { id: 1, brand: '다이소', item: '실내화', completed: false, createdAt: '2026-12-02' },
        { id: 2, brand: '올리브영', item: '수분크림, 립밤', completed: false, createdAt: '2026-12-02' },
        { id: 3, brand: 'CU편의점', item: '우유 1L', completed: true, createdAt: '2026-12-01' }
    ]
};

// 앱 상태 관리 변수
let appState = JSON.parse(localStorage.getItem('pinote_data')) || initialJsonData;
let isEditMode = false;
let currentCoords = null;
let alertedBrands = new Set();

// 로컬 스토리지 저장 함수
function saveState() {
    localStorage.setItem('pinote_data', JSON.stringify(appState));
}

// 페이지 로드 시 초기화
window.addEventListener('DOMContentLoaded', function() {
    initGeolocation();
    applyTheme(appState.settings.themeMode);
    const radiusSelect = document.getElementById('radiusSelect');
    const simRadiusLabel = document.getElementById('simRadiusLabel');
    if (radiusSelect) radiusSelect.value = appState.settings.alertRadius;
    if (simRadiusLabel) simRadiusLabel.textContent = appState.settings.alertRadius;
    renderAll();
});

// 1. 현재 위치 표시 및 실시간 추적 기능 (Google Geocoding + Places API 연동)
function initGeolocation() {
    const locText = document.getElementById('currentLocationText');
    if ("geolocation" in navigator) {
        navigator.geolocation.watchPosition(
            (position) => {
                const lat = position.coords.latitude;
                const lng = position.coords.longitude;
                currentCoords = { lat, lng };

                if (window.google && google.maps) {
                    const geocoder = new google.maps.Geocoder();
                    geocoder.geocode({ location: currentCoords }, (results, status) => {
                        if (status === "OK" && results[0]) {
                            const shortAddr = results[0].formatted_address.replace('대한민국 ', '');
                            locText.textContent = shortAddr;
                        } else {
                            locText.textContent = `현위치 GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
                        }
                    });

                    checkNearbyBrands(currentCoords);
                } else {
                    locText.textContent = `현위치 GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
                }
            },
            (error) => {
                locText.textContent = "현재 위치 권한 대기중";
            },
            { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
        );
    } else {
        locText.textContent = "위치 서비스를 지원하지 않는 브라우저";
    }
}

// Google Places API를 이용해 등록된 브랜드가 반경 내에 있는지 확인
function checkNearbyBrands(coords) {
    if (!window.google || !google.maps || !google.maps.places) return;

    const activeMemos = appState.memos.filter(m => !m.completed);
    const uniqueBrands = [...new Set(activeMemos.map(m => m.brand))];
    if (uniqueBrands.length === 0) return;

    const service = new google.maps.places.PlacesService(document.createElement('div'));
    const radius = appState.settings.alertRadius;

    uniqueBrands.forEach(brand => {
        if (alertedBrands.has(brand)) return;

        const request = {
            location: new google.maps.LatLng(coords.lat, coords.lng),
            radius: radius,
            keyword: brand
        };

        service.nearbySearch(request, (results, status) => {
            if (status === google.maps.places.PlacesServiceStatus.OK && results.length > 0) {
                const itemsForBrand = activeMemos
                    .filter(m => m.brand === brand)
                    .map(m => m.item)
                    .join(', ');

                triggerGpsAlert(brand, itemsForBrand, results[0].name);
                alertedBrands.add(brand);
            }
        });
    });
}

// 알람 배너 출력 공통 함수
function triggerGpsAlert(brand, items, storeDetailName = '') {
    document.getElementById('alertRadiusText').textContent = appState.settings.alertRadius;
    document.getElementById('alertTitle').textContent = storeDetailName 
        ? `'${storeDetailName}' 근처입니다!` 
        : `'${brand}' 매장 근처입니다!`;
    document.getElementById('alertItems').textContent = `구매할 물건: ${items}`;
    
    const banner = document.getElementById('gpsAlertBanner');
    banner.classList.remove('hidden');

    if (navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
    }
}

// 2. 전체 화면 렌더링 함수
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
            <div class="text-center py-12 opacity-60">
                <p class="text-3xl mb-2">📝</p>
                <p class="text-sm font-medium">등록된 쇼핑 메모가 없습니다.</p>
                <p class="text-xs mt-1">상단 + 버튼을 눌러 브랜드와 살 물건을 적어보세요!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = activeMemos.map(memo => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border transition hover:shadow-xs" style="border-color: var(--border-color);">
            <label class="flex items-center gap-3 cursor-pointer flex-1">
                <input type="checkbox" class="custom-checkbox" onchange="toggleMemoComplete(${memo.id})">
                <div>
                    <span class="inline-block text-xs font-bold px-2 py-0.5 rounded-md text-white mb-0.5" style="background-color: var(--accent-color);">
                        ${escapeHtml(memo.brand)}
                    </span>
                    <p class="text-sm sm:text-base font-medium">${escapeHtml(memo.item)}</p>
                </div>
            </label>
            ${isEditMode ? `
                <button onclick="deleteSingleMemo(${memo.id})" class="ml-2 px-2.5 py-1.5 rounded-lg bg-red-100 text-red-600 text-xs font-bold hover:bg-red-200 transition">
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
        <div class="p-4 rounded-2xl border flex items-center justify-between" style="border-color: var(--border-color);">
            <div>
                <div class="flex items-center gap-2">
                    <span class="text-lg">🏪</span>
                    <h3 class="font-bold text-base">${escapeHtml(brand)}</h3>
                </div>
                <p class="text-xs mt-1" style="color: var(--text-sub);">대기 품목: ${escapeHtml(brandGroups[brand].join(', '))}</p>
            </div>
            <span class="text-xs font-bold px-2.5 py-1 rounded-full text-white" style="background-color: var(--accent-color);">
                반경 ${appState.settings.alertRadius}m 감시중
            </span>
        </div>
    `).join('');
}

function renderCompletedList() {
    const container = document.getElementById('completedListContainer');
    const completedMemos = appState.memos.filter(m => m.completed);

    if (completedMemos.length === 0) {
        container.innerHTML = `<p class="text-center text-sm opacity-60 py-10">아직 구매 완료된 항목이 없습니다.</p>`;
        return;
    }

    container.innerHTML = completedMemos.map(memo => `
        <div class="flex items-center justify-between p-3.5 rounded-2xl border opacity-75" style="border-color: var(--border-color);">
            <label class="flex items-center gap-3 cursor-pointer flex-1">
                <input type="checkbox" checked class="custom-checkbox" onchange="toggleMemoComplete(${memo.id})">
                <div>
                    <span class="text-xs font-bold text-gray-500">${escapeHtml(memo.brand)}</span>
                    <p class="text-sm line-through text-gray-400">${escapeHtml(memo.item)}</p>
                </div>
            </label>
            <span class="text-[11px] font-bold px-2 py-0.5 rounded bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300">구매완료</span>
        </div>
    `).join('');
}

// 3. 체크박스 상태 토글
function toggleMemoComplete(id) {
    const memo = appState.memos.find(m => m.id === id);
    if (memo) {
        memo.completed = !memo.completed;
        saveState();
        renderAll();
        showToast(memo.completed ? `'${memo.item}' 구매 완료 처리되었습니다!` : `'${memo.item}' 항목이 리스트로 복원되었습니다.`);
    }
}

// 4. 새 메모 추가 모달 제어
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

// 5. 점 세개(...) 더보기 메뉴 기능
function toggleMoreMenu() {
    const menu = document.getElementById('moreDropdown');
    menu.classList.toggle('hidden');
}

document.addEventListener('click', function(e) {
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
    showToast('리스트가 클립보드에 복사되었습니다!');
}

function deleteSelectedOrAll() {
    appState.memos = appState.memos.filter(m => m.completed);
    saveState();
    renderAll();
    toggleMoreMenu();
    showToast('홈 리스트의 메모가 모두 삭제되었습니다.');
}

// 6. 목록 편집 기능
function toggleEditMode() {
    isEditMode = !isEditMode;
    const btn = document.getElementById('editModeBtn');
    const text = document.getElementById('editModeText');
    if (isEditMode) {
        btn.style.backgroundColor = 'var(--accent-color)';
        btn.style.color = '#ffffff';
        text.textContent = '편집 완료';
    } else {
        btn.style.backgroundColor = 'transparent';
        btn.style.color = 'var(--accent-color)';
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
    showToast('완료된 기록을 모두 비웠습니다.');
}

// 7. 알람 범위 설정 업데이트
function updateAlertRadius(val) {
    appState.settings.alertRadius = parseInt(val);
    document.getElementById('simRadiusLabel').textContent = val;
    alertedBrands.clear();
    saveState();
    renderPlacesList();
    if (currentCoords) checkNearbyBrands(currentCoords);
    showToast(`GPS 알람 반경이 ${val}m 이내로 설정되었습니다.`);
}

// 8. GPS 매장 근접 알람 시뮬레이션
function simulatePassingStore() {
    const activeMemos = appState.memos.filter(m => !m.completed);
    if (activeMemos.length === 0) {
        showToast('먼저 홈 화면에서 매장 메모를 추가해 주세요!');
        return;
    }
    const targetBrand = activeMemos[0].brand;
    const itemsForBrand = activeMemos
        .filter(m => m.brand === targetBrand)
        .map(m => m.item)
        .join(', ');

    triggerGpsAlert(targetBrand, itemsForBrand);
}

function closeGpsAlert() {
    document.getElementById('gpsAlertBanner').classList.add('hidden');
}

// 9. 하단 탭 전환 로직
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`tab-${tabName}`).classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.style.color = '#9ca3af';
        btn.classList.remove('font-bold');
    });
    const activeNav = document.getElementById(`nav-${tabName}`);
    activeNav.style.color = 'var(--accent-color)';
    activeNav.classList.add('font-bold');
}

// 10. 마이페이지: 다크모드 & 시스템모드 전환
function setThemeMode(mode) {
    appState.settings.themeMode = mode;
    saveState();
    applyTheme(mode);
    showToast(mode === 'dark' ? '다크 모드가 적용되었습니다.' : '시스템 기본 모드가 적용되었습니다.');
}

function applyTheme(mode) {
    const sysBtn = document.getElementById('themeSystemBtn');
    const darkBtn = document.getElementById('themeDarkBtn');

    if (mode === 'dark') {
        document.body.classList.add('dark-mode');
        darkBtn.style.borderColor = '#8fa600';
        darkBtn.style.backgroundColor = 'rgba(143, 166, 0, 0.15)';
        sysBtn.style.borderColor = 'var(--border-color)';
        sysBtn.style.backgroundColor = 'transparent';
    } else {
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (prefersDark) {
            document.body.classList.add('dark-mode');
        } else {
            document.body.classList.remove('dark-mode');
        }
        sysBtn.style.borderColor = '#667700';
        sysBtn.style.backgroundColor = 'rgba(102, 119, 0, 0.12)';
        darkBtn.style.borderColor = 'var(--border-color)';
        darkBtn.style.backgroundColor = 'transparent';
    }
}

// 토스트 메시지 표시 유틸리티
function showToast(msg) {
    const toast = document.getElementById('toastMsg');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 2500);
}

// XSS 방지용 HTML 이스케이프
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
