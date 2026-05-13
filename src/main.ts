import { createClient } from '@supabase/supabase-js';
import './style.css';

const AUTHOR_STORAGE_KEY = 'release-countdown-author-name';

type BoardRow = {
  id: string;
  author_name: string;
  body: string;
  created_at: string;
  user_id: string;
};

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
const releaseIso = import.meta.env.VITE_RELEASE_AT?.trim() ?? '';

const el = {
  countdown: document.getElementById('countdown')!,
  totalVisits: document.getElementById('total-visits')!,
  posts: document.getElementById('posts')!,
  form: document.getElementById('post-form') as HTMLFormElement,
  authorName: document.getElementById('post-author-name') as HTMLInputElement,
  body: document.getElementById('post-body') as HTMLTextAreaElement,
  status: document.getElementById('status')!,
  charCount: document.getElementById('char-count')!,
  submitBtn: document.getElementById('submit-btn') as HTMLButtonElement,
};

function formatTotal(v: unknown): string {
  if (v == null) return '—';
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n.toLocaleString('ja-JP') : '—';
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function tickCountdown(): void {
  if (!releaseIso) {
    el.countdown.textContent = '.env に VITE_RELEASE_AT（ISO日時）を設定してください';
    return;
  }
  const target = new Date(releaseIso).getTime();
  if (Number.isNaN(target)) {
    el.countdown.textContent = 'VITE_RELEASE_AT の日時が不正です';
    return;
  }
  const ms = target - Date.now();
  if (ms <= 0) {
    el.countdown.innerHTML = '<span class="live">リリース済み 🎉</span>';
    return;
  }
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  el.countdown.textContent = `${days}日 ${pad(h)}:${pad(m)}:${pad(s)}`;
}

setInterval(tickCountdown, 1000);
tickCountdown();

try {
  const saved = localStorage.getItem(AUTHOR_STORAGE_KEY)?.trim();
  if (saved && !el.authorName.value) el.authorName.value = saved.slice(0, 32);
} catch {
  /* ignore */
}

el.body.addEventListener('input', () => {
  el.charCount.textContent = `${el.body.value.length} / 200`;
});

if (!url || !anonKey) {
  el.status.textContent =
    '.env に VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY を設定し、npm run dev を再起動してください';
  el.submitBtn.disabled = true;
} else {
  const sb = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });

  async function refreshTotal(): Promise<void> {
    const { data, error } = await sb.rpc('get_release_visit_total');
    if (error) {
      el.status.textContent = error.message;
      return;
    }
    el.totalVisits.textContent = formatTotal(data);
  }

  async function boot(): Promise<void> {
    el.submitBtn.disabled = true;
    el.status.textContent = '';

    const {
      data: { session },
    } = await sb.auth.getSession();
    if (!session) {
      const { error } = await sb.auth.signInAnonymously();
      if (error) {
        el.status.textContent = error.message;
        el.submitBtn.disabled = false;
        return;
      }
    }

    const {
      data: { user },
    } = await sb.auth.getUser();
    const selfId = user?.id ?? null;

    function removePostArticle(id: string): void {
      el.posts.querySelector(`[data-id="${CSS.escape(id)}"]`)?.remove();
    }

    function makePostArticle(row: BoardRow): HTMLElement {
      const article = document.createElement('article');
      article.className = 'post';
      article.dataset.id = row.id;

      const nameEl = document.createElement('p');
      nameEl.className = 'post-name';
      nameEl.textContent = (row.author_name ?? '匿名').trim() || '匿名';

      const p = document.createElement('p');
      p.className = 'post-body';
      p.textContent = row.body.trim();

      const meta = document.createElement('div');
      meta.className = 'post-meta';

      const time = document.createElement('time');
      time.dateTime = row.created_at;
      time.textContent = new Date(row.created_at).toLocaleString('ja-JP');

      meta.append(time);

      if (selfId != null && row.user_id === selfId) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'post-delete';
        del.textContent = '削除';
        del.addEventListener('click', async () => {
          if (!confirm('このメッセージを削除しますか？')) return;
          del.disabled = true;
          el.status.textContent = '';
          const { error: delErr } = await sb.from('release_board_posts').delete().eq('id', row.id);
          if (delErr) {
            el.status.textContent = delErr.message;
            del.disabled = false;
            return;
          }
          removePostArticle(row.id);
        });
        meta.append(del);
      }

      article.append(nameEl, p, meta);
      return article;
    }

    function renderPosts(rows: BoardRow[]): void {
      el.posts.replaceChildren();
      const frag = document.createDocumentFragment();
      for (const row of rows) {
        frag.appendChild(makePostArticle(row));
      }
      el.posts.appendChild(frag);
    }

    function prependPostIfNew(row: BoardRow): void {
      if (el.posts.querySelector(`[data-id="${CSS.escape(row.id)}"]`)) return;
      el.posts.prepend(makePostArticle(row));
    }

    const { data: afterVisit, error: visitErr } = await sb.rpc('record_release_page_visit');
    if (visitErr) {
      el.status.textContent = visitErr.message;
      await refreshTotal();
    } else if (afterVisit != null) {
      el.totalVisits.textContent = formatTotal(afterVisit);
    }

    const { data: rows, error: postsErr } = await sb
      .from('release_board_posts')
      .select('id, author_name, body, created_at, user_id')
      .order('created_at', { ascending: false })
      .limit(80);

    if (postsErr) {
      el.status.textContent = postsErr.message;
    } else {
      renderPosts((rows ?? []) as BoardRow[]);
    }

    sb.channel('release-countdown')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'release_page_visits' },
        () => {
          void refreshTotal();
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'release_board_posts' },
        (payload) => {
          prependPostIfNew(payload.new as BoardRow);
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'release_board_posts' },
        (payload) => {
          const id = payload.old?.id as string | undefined;
          if (id) removePostArticle(id);
        },
      )
      .subscribe();

    el.submitBtn.disabled = false;
  }

  el.form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const authorRaw = el.authorName.value.trim();
    const text = el.body.value.trim();
    if (!authorRaw) {
      el.status.textContent = '名前を入力してください';
      el.authorName.focus();
      return;
    }
    if (!text) return;

    const { data: userData, error: userErr } = await sb.auth.getUser();
    if (userErr || !userData.user?.id) {
      el.status.textContent = userErr?.message ?? 'ログインできていません';
      return;
    }

    el.submitBtn.disabled = true;
    el.status.textContent = '';

    const { error } = await sb.from('release_board_posts').insert({
      author_name: authorRaw.slice(0, 32),
      body: text,
      user_id: userData.user.id,
    });

    if (error) {
      el.status.textContent = error.message;
    } else {
      try {
        localStorage.setItem(AUTHOR_STORAGE_KEY, authorRaw.slice(0, 32));
      } catch {
        /* ignore */
      }
      el.body.value = '';
      el.charCount.textContent = '0 / 200';
    }
    el.submitBtn.disabled = false;
  });

  void boot();
}
