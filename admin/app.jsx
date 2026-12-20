import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X, Menu, LogOut, CheckCircle2 } from "lucide-react";
import { Brand, Icon, Visit, api, useTask, Notice } from "../catalog/ui";
import { byId, visible, emptyProduct } from "../catalog/model";
import { Admin, sections } from "./context";
import Login from "./Login";
import Products from "./Products";
import Editor from "./Editor";
import Directory from "./Directory";
import Offers from "./Offers";
import "../catalog/ui.css";
import "./admin.css";

const logoutEvents = new BroadcastChannel("catalog-logout");

function App() {
  const [session, setSession] = useState(null),
    [db, setDB] = useState(null),
    [section, select] = useState("products");
  const [editor, setEditor] = useState(null),
    [message, notify] = useState(null),
    [menu, toggle] = useState(false);
  const dirty = useRef(false),
    returnTo = useRef(null),
    menuBtn = useRef(null);
  const { run, error, busy } = useTask();
  const load = (loggedIn) =>
    run(async () => {
      const session = loggedIn?.active ? loggedIn : await api("session");
      setSession(session);
      if (session.active) setDB(await api("admin"));
    });
  useEffect(() => {
    history.scrollRestoration = "manual";
    load();
  }, []);
  useEffect(() => {
    if (!session?.active) return;
    let cancelled = false;
    const lock = () => setSession({ ...session, active: false });
    logoutEvents.addEventListener("message", lock);
    async function checkSession() {
      if (document.hidden) return;
      try {
        const current = await api("session");
        if (!cancelled && current.expiresAt !== session.expiresAt)
          setSession(current);
      } catch {
        // При кратком обрыве связи продолжает действовать локальный таймер.
      }
    }
    const timer = setTimeout(lock, session.expiresAt - Date.now());
    document.addEventListener("visibilitychange", checkSession);
    window.addEventListener("pageshow", checkSession);
    window.addEventListener("catalog-unauthorized", lock);
    return () => {
      cancelled = true;
      logoutEvents.removeEventListener("message", lock);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkSession);
      window.removeEventListener("pageshow", checkSession);
      window.removeEventListener("catalog-unauthorized", lock);
    };
  }, [session]);
  useEffect(() => {
    if (!message) return;
    const dismiss = (e) => {
      if (!e.target.closest?.(".toast")) notify(null);
    };
    const timer = setTimeout(() => notify(null), 6500);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("input", dismiss);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("input", dismiss);
    };
  }, [message]);
  const leave = () =>
    !dirty.current ||
    window.confirm("Выйти без сохранения? Введённые изменения пропадут.");
  function closeEditor() {
    dirty.current = false;
    setEditor(null);
  }
  useEffect(() => {
    const protect = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const pop = () => {
      if (editor) {
        if (leave()) closeEditor();
        else history.pushState({ editor: true }, "", "#editor");
      }
    };
    const key = (e) => {
      if (e.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (menu) {
        toggle(false);
        menuBtn.current.focus();
      } else if (editor && leave()) back();
    };
    addEventListener("beforeunload", protect);
    addEventListener("popstate", pop);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("beforeunload", protect);
      removeEventListener("popstate", pop);
      removeEventListener("keydown", key);
    };
  }, [editor, menu]);
  useLayoutEffect(() => {
    if (editor) {
      window.scrollTo(0, 0);
      document.getElementById("editorTitle")?.focus({ preventScroll: true });
    } else if (returnTo.current) {
      const { id, top, edited } = returnTo.current;
      returnTo.current = null;
      window.scrollTo(0, top);
      const el = document.getElementById(id) || document.getElementById("add");
      el?.focus({ preventScroll: true });
      if (
        el &&
        (el.getBoundingClientRect().bottom < 0 ||
          el.getBoundingClientRect().top > innerHeight)
      )
        el.scrollIntoView({ block: "center" });
      if (
        edited &&
        !document.getElementById("edit-" + edited.id) &&
        section === "products"
      ) {
        notify({
          text: "Сохранённый товар не подходит под текущие фильтры.",
          reopen: edited,
        });
      }
    }
  }, [!!editor]);
  function open(p = emptyProduct(), id = "add") {
    returnTo.current = { id, top: window.scrollY };
    history.pushState({ editor: true }, "", "#editor");
    setEditor(p);
    notify(null);
  }
  function back() {
    closeEditor();
    if (history.state?.editor) history.back();
  }
  function navigate(key) {
    toggle(false);
    if (!leave()) return;
    if (editor) back();
    select(key);
    notify(null);
    window.scrollTo(0, 0);
  }
  async function save(change) {
    const result = await api("change", change);
    if (returnTo.current && change.kind === "products" && result.id) {
      returnTo.current.edited = byId(result.db.products, result.id);
    }
    setDB(result.db);
    return result;
  }
  function logout() {
    if (!leave()) return;
    run(async () => {
      await api("logout", {});
      logoutEvents.postMessage("logout");
      dirty.current = false;
      location.replace("/admin/");
    });
  }
  if (!db && session && !session.active)
    return <Login session={session} onLogin={load} />;
  if (!db)
    return (
      <main className="login panel">
        <h2>{error ? "Не удалось загрузить товары" : "Загружаем товары…"}</h2>
        <Notice error={error} retry={load} />
      </main>
    );
  const saved = message?.id && byId(db.products, message.id);
  return (
    <Admin.Provider
      value={{ db, open, back, save, notify, dirty, leave, load }}
    >
      <header className="top">
        <div className="wrap line">
          <button
            className="mobile icon"
            aria-label="Разделы"
            aria-expanded={menu}
            ref={menuBtn}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <Brand />
          <nav className={menu ? "expanded" : ""}>
            {Object.entries(sections).map(([k, v]) => (
              <button
                key={k}
                aria-current={section === k ? "page" : undefined}
                onClick={() => navigate(k)}
              >
                {v}
              </button>
            ))}
          </nav>
          <div className="line account">
            <Visit />
            <Icon
              icon={LogOut}
              label="Выйти"
              onClick={logout}
              disabled={busy}
            />
          </div>
        </div>
      </header>
      {!session.active && (
        <Login session={session} resume onLogin={setSession} />
      )}
      {error && <Notice error={error} retry={load} />}
      {section === "products" ? (
        <>
          <div hidden={!!editor}>
            <Products />
          </div>
          {editor && <Editor initial={editor} />}
        </>
      ) : section === "offers" ? (
        <Offers />
      ) : (
        <Directory key={section} kind={section} />
      )}
      {message && (
        <div className="toast line" role="status">
          <CheckCircle2 />
          <span>{message.text}</span>
          {message.reopen && (
            <button onClick={() => open(message.reopen)}>Открыть товар</button>
          )}
          {saved && visible(db, saved) && <Visit p={saved} />}
          <Icon
            icon={X}
            label="Закрыть уведомление"
            onClick={() => notify(null)}
          />
        </div>
      )}
    </Admin.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
