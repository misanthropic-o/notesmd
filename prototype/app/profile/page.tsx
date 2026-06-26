"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

import AppShell from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { api, ValidationError } from "@/lib/api";

const AVATARS = ["🙂","😎","🦊","🐼","🐧","🦉","🐙","🦄","🐝","🌟","🚀","🎩","🧙","🥷","👩‍💻","👨‍💻","🧑‍🚀","🐉","🍀","🔥"];

export default function ProfilePage() {
  const { user, stats, loading, applyUser, refresh } = useAuth();

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [avatar, setAvatar] = useState("🙂");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user) {
      setName(user.name);
      setBio(user.bio);
      setAvatar(user.avatarEmoji);
    }
  }, [user]);

  const dirty = user ? name !== user.name || bio !== user.bio || avatar !== user.avatarEmoji : false;

  const save = async () => {
    setErr({});
    if (!name.trim()) {
      setErr({ name: "Имя не может быть пустым." });
      return;
    }
    setSaving(true);
    try {
      const { user: updated } = await api.updateProfile({ name, bio, avatarEmoji: avatar });
      applyUser(updated);
      await refresh();
      toast.success("Профиль сохранён");
    } catch (e: any) {
      if (e instanceof ValidationError) setErr(e.errors);
      toast.error(e.message || "Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  };

  const breadcrumb = <span className="current">👤 Профиль</span>;

  return (
    <AppShell breadcrumb={breadcrumb}>
      <div className="editor-scroll">
        <div className="set-wrap">
          <h1>Профиль</h1>

          {loading && <p className="muted">Загрузка…</p>}

          {!loading && !user && (
            <div className="card">
              <h2>Вы не вошли</h2>
              <p className="sub">Войдите или зарегистрируйтесь, чтобы управлять профилем и создавать заметки.</p>
              <Link href="/auth" className="btn primary" style={{ textDecoration: "none" }}>
                Войти / Регистрация
              </Link>
            </div>
          )}

          {!loading && user && (
            <>
              {/* Шапка профиля */}
              <div className="card profile-hero">
                <div className="profile-avatar">{avatar}</div>
                <div>
                  <div className="profile-name">{user.name}</div>
                  <div className="profile-email">{user.email}</div>
                  <div className="profile-since muted">
                    На сайте с {new Date(user.createdAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })}
                  </div>
                </div>
              </div>

              {/* Статистика */}
              <div className="stat-grid">
                <div className="stat">
                  <div className="stat-num">{stats?.authored ?? 0}</div>
                  <div className="stat-lbl">создано вами</div>
                </div>
                <div className="stat">
                  <div className="stat-num">{stats?.workspace ?? 0}</div>
                  <div className="stat-lbl">страниц в пространстве</div>
                </div>
              </div>

              {/* Редактирование */}
              <div className="card">
                <h2>Редактировать профиль</h2>
                <p className="sub">Имя и аватар видны рядом с вашими страницами.</p>

                <div className="field" style={{ marginBottom: 16 }}>
                  <label>Аватар</label>
                  <div className="avatar-pick">
                    {AVATARS.map((a) => (
                      <button
                        key={a}
                        className={"avatar-opt" + (a === avatar ? " is-on" : "")}
                        onClick={() => setAvatar(a)}
                        type="button"
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={"field" + (err.name ? " is-error" : "")}>
                  <label>Имя</label>
                  <input value={name} onChange={(e) => setName(e.target.value)} />
                  {err.name && <div className="hint">{err.name}</div>}
                </div>

                <div className="field">
                  <label>E-mail</label>
                  <input value={user.email} disabled style={{ background: "var(--bg-sidebar)", color: "var(--text-faint)" }} />
                  <div className="hint">E-mail изменить нельзя.</div>
                </div>

                <div className="field">
                  <label>О себе</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Пара слов о себе…"
                    rows={3}
                    style={{
                      width: "100%",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "var(--radius)",
                      padding: "8px 10px",
                      fontSize: 14,
                      fontFamily: "inherit",
                      resize: "vertical",
                      outline: "none",
                    }}
                  />
                </div>

                <button className="btn primary" onClick={save} disabled={!dirty || saving}>
                  {saving ? "Сохранение…" : "Сохранить профиль"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </AppShell>
  );
}
