import React, { useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Brand, Visit, Field, Icon, Notice, api, useTask } from "../catalog/ui";

function Password({ setup, repeat = false }) {
  const [shown, show] = useState(false);
  const name = repeat ? "repeat" : "password";
  const label = repeat
    ? "Повторите пароль"
    : setup
      ? "Придумайте пароль"
      : "Пароль";
  return (
    <div className="field">
      <label htmlFor={name}>
        <span>{label}</span>
      </label>
      <div className="password">
        <input
          id={name}
          name={name}
          required
          type={shown ? "text" : "password"}
          autoComplete={setup ? "new-password" : "current-password"}
          minLength={setup ? 10 : undefined}
          maxLength={128}
          aria-describedby={setup && !repeat ? "passwordHint" : undefined}
        />
        <Icon
          icon={shown ? EyeOff : Eye}
          label={
            (shown ? "Скрыть" : "Показать") +
            (repeat ? " повтор пароля" : " пароль")
          }
          onClick={() => show(!shown)}
        />
      </div>
      {setup && !repeat && (
        <small id="passwordHint">От 10 до 128 символов</small>
      )}
    </div>
  );
}

export default function Login({ session, resume = false, onLogin }) {
  const { run, error, busy, setError } = useTask();
  const { setup, linkEmail, demo } = session;
  const dialog = useRef(null);
  useLayoutEffect(() => {
    if (resume) dialog.current.showModal();
  }, [resume]);

  function submit(e) {
    e.preventDefault();
    const { email, password, repeat, code } = Object.fromEntries(
      new FormData(e.currentTarget),
    );
    run(async () => {
      if (setup && password !== repeat) throw new Error("Пароли не совпадают.");
      const result = await api("login", { email, password, code });
      await onLogin(result);
    });
  }

  const form = (
    <form
      method="post"
      className="login panel stack"
      onSubmit={submit}
      onInput={() => setError(null)}
    >
      <div className="line">
        <LockKeyhole />
        <small>{demo ? "Тестовый каталог" : "Управление каталогом"}</small>
      </div>
      <h1 id="loginTitle">
        {setup
          ? "Первый вход"
          : linkEmail
            ? "Привяжите почту"
            : "Вход в каталог"}
      </h1>
      {resume && <p>Сеанс завершён. Войдите снова, чтобы продолжить работу.</p>}
      {linkEmail && (
        <p>
          Укажите почту для следующих входов и введите текущий пароль. Пароль
          останется прежним.
        </p>
      )}
      {setup && (
        <>
          <small>
            Откройте файл в Проводнике и скопируйте код. Он нужен только один
            раз.
          </small>
          <code>
            %LOCALAPPDATA%\VyborKuhni\{demo ? "demo" : "catalog"}
            \first-login.txt
          </code>
          <Field label="Код первого входа">
            <input autoFocus required name="code" autoComplete="off" />
          </Field>
        </>
      )}
      <Field label="Электронная почта">
        <input
          type="email"
          name="email"
          required
          autoFocus={!setup}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          placeholder="name@example.ru"
          aria-invalid={error?.field === "email"}
        />
      </Field>
      <Password setup={setup} />
      {setup && <Password setup repeat />}
      <Notice error={error} />
      <button className="primary" type="submit" disabled={busy}>
        {busy
          ? "Проверяем…"
          : setup || linkEmail
            ? "Сохранить и войти"
            : "Войти"}
      </button>
    </form>
  );
  if (resume)
    return (
      <dialog
        className="reauth"
        ref={dialog}
        aria-labelledby="loginTitle"
        onCancel={(e) => e.preventDefault()}
      >
        {form}
      </dialog>
    );
  return (
    <>
      <header className="top">
        <div className="wrap between">
          <Brand />
          <Visit />
        </div>
      </header>
      <main>{form}</main>
    </>
  );
}
