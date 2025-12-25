const API_BASE = ''; // same origin (server serves public)
let page = 1;
let pageSize = 10;
let currentQuery = '';
let currentCategory = '';
let loading = false;

const NEWS_ENDPOINT = '/api/searchNews';
const TOP_ENDPOINT = '/api/top';

// Close tooltip (moved to global scope to be accessible from HTML)
function closeTooltip() {
    document.getElementById("welcomeTooltip").classList.add("hidden");
    localStorage.setItem("tooltipShown", "true");
}

// Show tooltip only once per user (moved to global scope)
window.onload = function() {
    if (!localStorage.getItem("tooltipShown")) {
        document.getElementById("welcomeTooltip").classList.remove("hidden");
    }
};

document.addEventListener('DOMContentLoaded', () => {
    // DOM refs
    const searchInput = document.getElementById('searchInput');
    const searchBtn = document.getElementById('searchBtn');
    const dotsBtn = document.getElementById('dotsBtn');
    const historyMenu = document.getElementById('historyMenu');
    const historyList = document.getElementById('historyList');
    const clearHistoryBtn = document.getElementById('clearHistoryBtn');
    const closeHistoryBtn = document.getElementById('closeHistoryBtn');
    const darkToggle = document.getElementById('darkToggle');
    const newsContainer = document.getElementById('newsContainer');
    const loadingDiv = document.getElementById('loading');
    const categories = document.querySelectorAll('.categories button');
    const trendingList = document.getElementById('trendingList');
    const applyFilters = document.getElementById('applyFilters');
    const fromDate = document.getElementById('fromDate');
    const toDate = document.getElementById('toDate');
    const language = document.getElementById('language');
    const sourceInput = document.getElementById('source');
    const favoritesBtn = document.getElementById('favoritesBtn');
    const favoritesList = document.getElementById('favoritesList');

    // dark mode persist
    if (localStorage.getItem('dark') === '1') document.body.classList.add('dark-mode');

    // initial trending
    loadTrending();

    // events
    searchBtn.onclick = () => {
        page = 1;
        currentCategory = '';
        doSearch();
    };
    searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            page = 1;
            currentCategory = '';
            doSearch();
        }
    });

    dotsBtn.onclick = () => {
        historyMenu.classList.toggle('hidden');
        if (!historyMenu.classList.contains('hidden')) loadHistory();
    };

    clearHistoryBtn.onclick = () => {
        localStorage.removeItem('history');
        loadHistory();
    };

    if (closeHistoryBtn) {
        closeHistoryBtn.onclick = () => {
            historyMenu.classList.add('hidden');
        };
    }

    darkToggle.onclick = () => {
        document.body.classList.toggle('dark-mode');
        localStorage.setItem('dark', document.body.classList.contains('dark-mode') ? '1' : '0');
    };

    categories.forEach(btn => {
        btn.addEventListener('click', () => {
            currentCategory = btn.dataset.cat.toLowerCase() || '';
            page = 1;
            searchInput.value = '';
            doSearch();
        });
    });

    applyFilters.onclick = () => {
        page = 1;
        doSearch();
    };

    // infinite scroll
    window.addEventListener('scroll', () => {
        if ((window.innerHeight + window.scrollY) >= (document.body.offsetHeight - 200) && !loading) {
            page++;
            doSearch({ append: true });
        }
    });

    // Favorites toggle
    if (favoritesBtn) {
        favoritesBtn.onclick = () => {
            historyMenu.classList.add('hidden');
            favoritesList.parentElement.parentElement.classList.toggle('hidden');
            if (!favoritesList.parentElement.parentElement.classList.contains('hidden')) {
                loadFavorites();
            }
        };
    }

    // helper functions
    async function doSearch({ append = false } = {}) {
        loading = true;
        loadingDiv.classList.remove('hidden');

        let url;
        const params = new URLSearchParams();

        if (currentCategory) {
            url = `${TOP_ENDPOINT}`;
            params.append('category', currentCategory);
            currentQuery = currentCategory;
        } else {
            const q = searchInput.value || '';
            currentQuery = q;
            if (q) params.append('q', q);
            url = `${NEWS_ENDPOINT}`;
        }
        // --- Filter handling (replace existing filter-appending code) ---
if (fromDate.value) {
    params.append('from', fromDate.value);
}
if (toDate.value) {
    params.append('to', toDate.value);
}

// language: only when set and not blank
if (language.value && language.value.trim() !== "") {
    params.append('language', language.value.trim());
}

// source / keyword handling (clean, single append)
if (sourceInput.value && sourceInput.value.trim() !== "") {
    const raw = sourceInput.value.trim();
    const val = raw.toLowerCase();
    const validSources = ["bbc-news", "cnn", "the-verge", "espn-cric-info", "the-hindu"]; // extend as needed

    if (validSources.includes(val)) {
        // treat as source id (single 'sources' param)
        params.append('sources', val);
    } else {
        // treat as keyword — append to q (if q already present, add with space)
        const existingQ = params.get('q') || '';
        params.set('q', (existingQ ? existingQ + ' ' : '') + raw);
    }
}

       
        params.append('page', page);
        params.append('pageSize', pageSize);

        const fullUrl = `${url}?${params.toString()}`;
        const res = await fetch(fullUrl);
        const data = await res.json();
        const articles = data.articles || [];

        if (!append) newsContainer.innerHTML = '';
        articles.forEach(a => newsContainer.appendChild(renderArticle(a)));

        // Save search history
        if (page === 1 && currentQuery) {
            let history = JSON.parse(localStorage.getItem('history') || '[]');
            history.unshift({ query: currentQuery, createdAt: Date.now() });
            history = history.slice(0, 20); // keep latest 20
            localStorage.setItem('history', JSON.stringify(history));
        }

        loading = false;
        loadingDiv.classList.add('hidden');
    }

    function renderArticle(a) {
        const div = document.createElement('div');
        div.className = 'article';
        div.innerHTML = `
            ${a.urlToImage ? `<img src="${a.urlToImage}" alt="img">` : ''}
            <h3>${a.title || ''}</h3>
            <div class="meta">${a.source?.name || a.source || ''} • ${new Date(a.publishedAt || '').toLocaleString()}</div>
            <p>${a.description || ''}</p>
            <div class="actions">
                <a href="${a.url}" target="_blank">Read</a>
                <button class="favBtn">⭐</button>
                <button class="shareBtn">Share</button>
            </div>
        `;
        const favBtn = div.querySelector('.favBtn');
        favBtn.onclick = () => {
            let favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
            if (!favorites.find(f => f.url === a.url)) {
                favorites.push({ title: a.title, url: a.url, source: a.source?.name || '' });
                localStorage.setItem('favorites', JSON.stringify(favorites));
                alert('Saved to favorites');
            } else {
                alert('Already in favorites');
            }
        };
        const shareBtn = div.querySelector('.shareBtn');
        shareBtn.onclick = () => {
            if (navigator.share) navigator.share({ title: a.title, url: a.url }).catch(() => {});
            else prompt('Copy link:', a.url);
        };
        return div;
    }

    function loadHistory() {
        const history = JSON.parse(localStorage.getItem('history') || '[]');
        historyList.innerHTML = history.map(item => `<li><button class="histItem">${item.query}</button> <small>${new Date(item.createdAt).toLocaleString()}</small></li>`).join('');
        document.querySelectorAll('.histItem').forEach(b => {
            b.onclick = (e) => {
                searchInput.value = e.target.textContent;
                page = 1;
                doSearch();
            };
        });
    }

    async function loadTrending() {
        const r = await fetch('/api/top?country=us&pageSize=8');
        const data = await r.json();
        const arr = data.articles || [];
        trendingList.innerHTML = arr.map(a => `<div class="trend"><h4>${a.title}</h4><p>${a.source.name}</p></div>`).join('');
    }

    function loadFavorites() {
        const favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
        favoritesList.innerHTML = favorites.map((item, index) => `
            <li>
                <a href="${item.url}" target="_blank">${item.title}</a>
                <small>${item.source}</small>
                <button class="deleteFavBtn" data-index="${index}">❌</button>
            </li>
        `).join('');

        document.querySelectorAll('.deleteFavBtn').forEach(btn => {
            btn.onclick = (e) => {
                let favorites = JSON.parse(localStorage.getItem('favorites') || '[]');
                favorites.splice(e.target.dataset.index, 1);
                localStorage.setItem('favorites', JSON.stringify(favorites));
                loadFavorites();
            };
        });
    }

    // expose for console
    window.doSearch = doSearch;
    window.loadHistory = loadHistory;
    window.loadTrending = loadTrending;
});
