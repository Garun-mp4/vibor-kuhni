import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { X, Menu, LogOut, CheckCircle2, LockKeyhole } from "lucide-react";
import { Brand, Icon, Visit, Field, api, useTask, Notice } from "../catalog/ui";
import { byId, visible, emptyProduct } from "../catalog/model";
import { Admin, sections } from "./context";
import Products from "./Products";
import Editor from "./Editor";
import Directory from "./Directory";
import Offers from "./Offers";
import "../catalog/ui.css";
import "./admin.css";

function Login({ session, onLogin }) {
  const { run, error, busy } = useTask();
  const { setup, demo } = session;
  function submit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    run(async () => {
      if (setup && values.password !== values.repeat)
        throw new Error("Пароли не совпадают.");
      await api("login", values);
      onLogin();
    });
  }
  return (
    <>
      <header className="top">
        <div className="wrap between">
          <Brand />
          <Visit />
        </div>
      </header>
      <main className="login panel stack">
        <LockKeyhole />
        <h1>{setup ? "Первый вход" : "Вход в каталог"}</h1>
        <small>
          {demo ? "Тестовый каталог" : "Локальный каталог"} · Только на этом
          компьютере
        </small>
        <form onSubmit={submit} className="stack">
          {setup && (
            <>
              <p>
                Скопируйте код из файла <strong>first-login.txt</strong>.
                Вставьте этот путь в адресную строку Проводника, чтобы открыть
                файл.
              </p>
              <code>
                %LOCALAPPDATA%\VyborKuhni\{demo ? "demo" : "catalog"}
                \first-login.txt
              </code>
              <Field label="Код первого входа">
                <input autoFocus required name="code" autoComplete="off" />
              </Field>
            </>
          )}
          <Field
            label={setup ? "Придумайте пароль" : "Пароль"}
            hint={setup ? "От 10 до 128 символов" : ""}
          >
            <input
              required
              autoFocus={!setup}
              autoComplete={setup ? "new-password" : "current-password"}
              type="password"
              name="password"
              minLength="10"
              maxLength="128"
            />
          </Field>
          {setup && (
            <Field label="Повторите пароль">
              <input
                required
                type="password"
                autoComplete="new-password"
                name="repeat"
              />
            </Field>
          )}
          <Notice error={error} />
          <button className="primary" disabled={busy}>
            {busy ? "Проверяем…" : setup ? "Сохранить пароль и войти" : "Войти"}
          </button>
        </form>
      </main>
    </>
  );
}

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
  const load = () =>
    run(async () => {
      const session = await api("session");
      setSession(session);
      setDB(session.active ? await api("admin") : null);
    });
  useEffect(() => {
    history.scrollRestoration = "manual";
    load();
  }, []);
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
      dirty.current = false;
      location.replace("/admin/");
    });
  }
  if (session && !session.active)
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
