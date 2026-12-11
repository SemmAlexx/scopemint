"use client";
import { useEffect, useRef, useState } from "react";
import {
  Draft,
  Estimate,
  Workspace,
  Profile,
  Final,
  LIMITS,
  newDraft,
  calculate,
  money,
  createEstimate,
  finalize,
  revise,
  backupText,
  parseBackup,
  sampleProfile,
  ProfileSchema,
  Refusal,
} from "../lib/domain";
import {
  loadWorkspace,
  commitWorkspace,
  replaceWorkspace,
} from "../lib/storage";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const copy = <T,>(x: T): T => structuredClone(x);
function errorText(e: unknown) {
  if (e instanceof Error && e.name === "ZodError") {
    const issues = (
      e as unknown as {
        issues: { path: (string | number)[]; message: string }[];
      }
    ).issues;
    return issues
      .slice(0, 3)
      .map((i) => (i.path.length ? i.path.join(".") + ": " : "") + i.message)
      .join(" ");
  }
  return e instanceof Error
    ? e.message
    : "The operation could not be completed.";
}
function download(data: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => {
      dialog?.close();
      previous?.focus();
    };
  }, []);
  return (
    <dialog ref={ref} onCancel={onClose} aria-label={title}>
      <div className="modal-heading">
        <h2>{title}</h2>
        <button
          className="icon-button"
          aria-label="Close dialog"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
type Confirm = {
  title: string;
  description: string;
  button: string;
  action: () => Promise<void> | void;
  danger?: boolean;
};
export default function Studio() {
  const [w, setW] = useState<Workspace | null>(null),
    [view, setView] = useState("estimates"),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState<Draft | null>(null),
    [profile, setProfile] = useState<Profile | null>(null),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [failed, setFailed] = useState(false),
    [filter, setFilter] = useState("active"),
    [search, setSearch] = useState(""),
    [confirm, setConfirm] = useState<Confirm | null>(null),
    [restore, setRestore] = useState<Workspace | null>(null),
    [restoreAck, setRestoreAck] = useState(false),
    [incoming, setIncoming] = useState(false),
    [offlineReady, setOfflineReady] = useState(false),
    [offlineUnavailable, setOfflineUnavailable] = useState(false),
    [online, setOnline] = useState(true),
    [update, setUpdate] = useState<ServiceWorker | null>(null),
    [installEvent, setInstallEvent] = useState<
      (Event & { prompt: () => Promise<void> }) | null
    >(null);
  const channel = useRef<BroadcastChannel | null>(null),
    file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    loadWorkspace()
      .then((data) => {
        setW(data);
        setProfile(copy(data.profile));
      })
      .catch((e) => {
        setFailed(true);
        setError(errorText(e));
      });
    setOnline(navigator.onLine);
    const on = () => setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("scopemint-workspace-v1");
      channel.current.onmessage = () => setIncoming(true);
    }
    const installed = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as Event & { prompt: () => Promise<void> });
    };
    window.addEventListener("beforeinstallprompt", installed);
    if ("serviceWorker" in navigator && navigator.serviceWorker) {
      navigator.serviceWorker
        .getRegistration(base + "/")
        .then((r) => {
          if (r?.active) setOfflineReady(true);
        })
        .catch(() => {});
      navigator.serviceWorker
        .register(base + "/sw.js", { scope: base + "/" })
        .then((reg) => {
          if (reg.waiting) setUpdate(reg.waiting);
          reg.addEventListener("updatefound", () => {
            const worker = reg.installing;
            worker?.addEventListener("statechange", () => {
              if (
                worker.state === "redundant" &&
                !navigator.serviceWorker.controller
              )
                setOfflineUnavailable(true);
              if (
                worker.state === "installed" &&
                navigator.serviceWorker.controller
              )
                setUpdate(worker);
            });
          });
          return navigator.serviceWorker.ready;
        })
        .then(() => setOfflineReady(true))
        .catch(() => setOfflineUnavailable(true));
    } else setOfflineUnavailable(true);
    return () => {
      channel.current?.close();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
      window.removeEventListener("beforeinstallprompt", installed);
    };
  }, []);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function write(change: (next: Workspace) => void) {
    if (!w) throw new Refusal("The workspace is still opening.");
    const next = await commitWorkspace(w.rev, change);
    setW(next);
    setIncoming(false);
    channel.current?.postMessage({ rev: next.rev });
    return next;
  }
  function guard(action: () => void) {
    if (dirty)
      setConfirm({
        title: "Discard unsaved changes?",
        description:
          "Your saved version will stay intact. Changes currently in these fields have not been saved.",
        button: "Discard changes",
        danger: true,
        action: () => {
          setDirty(false);
          action();
        },
      });
    else action();
  }
  function navigate(next: string) {
    guard(() => {
      setView(next);
      setError("");
      setNotice("");
      if (next === "business" && w) setProfile(copy(w.profile));
    });
  }
  function open(id: string, data = w) {
    if (!data) return;
    const r = data.records.find((r) => r.id === id);
    if (!r) return;
    setSelected(id);
    setDraft(r.draft ? copy(r.draft) : null);
    setDirty(false);
    setView("editor");
    setError("");
    setNotice("");
  }
  function create(sample = false) {
    guard(
      () =>
        void run(async () => {
          let id = "";
          const next = await write((n) => {
            id = createEstimate(n, sample);
          });
          open(id, next);
        }),
    );
  }
  function change<K extends keyof Draft>(key: K, value: Draft[K]) {
    if (draft) {
      setDraft({ ...draft, [key]: value });
      setDirty(true);
    }
  }
  function changeLine(id: string, key: string, value: string) {
    if (draft)
      change(
        "items",
        draft.items.map((r) => (r.id === id ? { ...r, [key]: value } : r)),
      );
  }
  async function save() {
    if (!draft) return;
    await run(async () => {
      const next = await write((n) => {
        const r = n.records.find((r) => r.id === selected);
        if (!r || r.archived || !r.draft)
          throw new Refusal(
            "The saved estimate changed. Reload the workspace.",
          );
        r.draft = copy(draft);
        r.updatedAt = new Date().toISOString();
      });
      open(selected, next);
      setNotice("Draft saved on this device.");
    });
  }
  async function issue() {
    if (!w || !draft) return;
    await run(async () => {
      const candidate = copy(w),
        r = candidate.records.find((r) => r.id === selected)!;
      r.draft = copy(draft);
      const f = finalize(candidate, selected);
      const { makePDF } = await import("../lib/pdf");
      const pdf = await makePDF(r, f);
      const next = await write((n) => {
        n.records = candidate.records;
      });
      open(selected, next);
      setNotice(
        "Final version " + f.version + " saved. Your PDF is downloading.",
      );
      download(
        pdf as BlobPart,
        r.number + "-v" + f.version + ".pdf",
        "application/pdf",
      );
    });
  }
  async function exportPDF(r: Estimate, f: Final) {
    await run(async () => {
      const { makePDF } = await import("../lib/pdf");
      const bytes = await makePDF(r, f);
      download(
        bytes as BlobPart,
        r.number + "-v" + f.version + ".pdf",
        "application/pdf",
      );
      setNotice("PDF prepared from final version " + f.version + ".");
    });
  }
  function revision(r: Estimate) {
    void run(async () => {
      const next = await write((n) => revise(n, r.id));
      open(r.id, next);
      setNotice(
        "Revision draft created. Previous final versions are preserved.",
      );
    });
  }
  function archive(r: Estimate, value: boolean) {
    setConfirm({
      title: value ? "Archive this estimate?" : "Restore this estimate?",
      description: value
        ? "The draft and all final versions will stay in Archive. You can restore them later."
        : "The estimate will return to your active workspace.",
      button: value ? "Archive estimate" : "Restore estimate",
      action: () =>
        run(async () => {
          await write((n) => {
            const found = n.records.find((x) => x.id === r.id)!;
            found.archived = value;
            found.updatedAt = new Date().toISOString();
          });
          setView("estimates");
          setDirty(false);
          setNotice(value ? "Estimate archived." : "Estimate restored.");
        }),
    });
  }
  function remove(r: Estimate) {
    setConfirm({
      title: "Permanently delete " + r.number + "?",
      description:
        "This deletes the archived draft and every final version on this browser. Make a backup first if you may need them again.",
      button: "Delete permanently",
      danger: true,
      action: () =>
        run(async () => {
          await write((n) => {
            const found = n.records.find((x) => x.id === r.id);
            if (!found?.archived)
              throw new Refusal(
                "Only archived estimates can be permanently deleted.",
              );
            n.records = n.records.filter((x) => x.id !== r.id);
          });
          setNotice("Archived estimate permanently deleted.");
        }),
    });
  }
  function reload() {
    guard(
      () =>
        void run(async () => {
          const next = await loadWorkspace();
          setW(next);
          setProfile(copy(next.profile));
          setIncoming(false);
          if (selected && next.records.some((r) => r.id === selected))
            open(selected, next);
          else setView("estimates");
          setNotice("Workspace reloaded from this browser.");
        }),
    );
  }
  async function importFile(f?: File) {
    if (!f) return;
    await run(async () => {
      if (f.size > LIMITS.bytes) throw new Refusal("Backup exceeds 4 MiB.");
      const incoming = parseBackup(new Uint8Array(await f.arrayBuffer()));
      setRestore(incoming);
      setRestoreAck(false);
    });
    if (file.current) file.current.value = "";
  }
  async function doRestore() {
    if (!w || !restore) return;
    await run(async () => {
      const next = await replaceWorkspace(w.rev, restore);
      setW(next);
      setProfile(copy(next.profile));
      setRestore(null);
      setIncoming(false);
      setDirty(false);
      setSelected("");
      setDraft(null);
      setFilter("active");
      setSearch("");
      setView("estimates");
      channel.current?.postMessage({ rev: next.rev });
      setNotice("Backup restored atomically on this browser.");
    });
  }
  const record = w?.records.find((r) => r.id === selected);
  let totals: ReturnType<typeof calculate> | null = null,
    calculationError = "";
  if (draft)
    try {
      totals = calculate(draft);
    } catch (e) {
      calculationError = errorText(e);
    }
  const shown =
    w?.records.filter(
      (r) =>
        (filter === "archived" ? r.archived : !r.archived) &&
        (filter === "drafts"
          ? !!r.draft
          : filter === "finalized"
            ? !r.draft
            : true) &&
        [
          r.number,
          r.draft?.title ?? r.finals.at(-1)?.draft.title ?? "",
          r.draft?.client ?? r.finals.at(-1)?.draft.client ?? "",
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    ) ?? [];
  if (failed)
    return (
      <main className="storage-failure">
        <b className="wordmark">ScopeMint</b>
        <h1>Local storage is unavailable.</h1>
        <p>
          Your saved data has not been replaced. Enable browser storage or open
          a regular browser window, then reload.
        </p>
        <p role="alert">{error}</p>
        <button className="primary" onClick={() => location.reload()}>
          Try again
        </button>
      </main>
    );
  if (!w)
    return (
      <main className="loading">
        <b className="wordmark">ScopeMint</b>
        <p>Opening your workspace…</p>
      </main>
    );
  return (
    <>
      <header className="app-header">
        <a
          className="brand"
          href={base + "/"}
          onClick={(e) => {
            e.preventDefault();
            navigate("estimates");
          }}
        >
          <img src={base + "/icon.svg"} width="34" height="34" alt="" />
          <span>ScopeMint</span>
        </a>
        <nav aria-label="Main navigation">
          {[
            ["estimates", "Estimates"],
            ["business", "Business details"],
            ["backup", "Backup & privacy"],
            ["help", "Help"],
          ].map(([key, label]) => (
            <button
              key={key}
              className={
                view === key || (key === "estimates" && view === "editor")
                  ? "active"
                  : ""
              }
              disabled={busy}
              onClick={() => navigate(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="device-state">
          <span className={offlineReady ? "ready-dot" : "pending-dot"} />
          <span>
            {offlineReady
              ? online
                ? "Offline ready"
                : "Working offline"
              : offlineUnavailable
                ? "Online mode"
                : "Preparing offline use"}
          </span>
        </div>
      </header>
      <main className="main-content">
        {error && (
          <div className="alert" role="alert" aria-label="Action error">
            <div>
              <strong>We could not complete that action.</strong>
              <p>{error}</p>
            </div>
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            {notice}
          </div>
        )}
        {incoming && (
          <div className="incoming" role="status">
            <p>Another tab changed this workspace. Reload before saving.</p>
            <button className="secondary" disabled={busy} onClick={reload}>
              Reload workspace
            </button>
          </div>
        )}
        {update && (
          <div className="incoming">
            <p>An app update is ready. Save your changes before reloading.</p>
            <button
              className="secondary"
              disabled={dirty || busy}
              onClick={() => {
                navigator.serviceWorker.addEventListener(
                  "controllerchange",
                  () => location.reload(),
                  { once: true },
                );
                update.postMessage("ACTIVATE_UPDATE");
              }}
            >
              Apply update
            </button>
          </div>
        )}
        {view === "estimates" && (
          <>
            <section className="page-heading">
              <div>
                <span className="eyebrow">YOUR ESTIMATE STUDIO</span>
                <h1>
                  Good work starts
                  <br className="desktop-break" /> with a clear scope.
                </h1>
                <p>
                  Shape the work. Keep the numbers clear. Share a polished PDF.
                </p>
              </div>
              <div className="heading-actions">
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => create(true)}
                >
                  Explore a sample
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => create()}
                >
                  Create estimate
                </button>
              </div>
            </section>
            <section className="stats" aria-label="Workspace overview">
              <div>
                <span>Drafts in progress</span>
                <strong>
                  {w.records.filter((r) => !r.archived && r.draft).length}
                </strong>
                <small>Ready when you are.</small>
              </div>
              <div>
                <span>Finalized estimates</span>
                <strong>
                  {w.records.filter((r) => !r.archived && !r.draft).length}
                </strong>
                <small>Saved versions, clear history.</small>
              </div>
              <div className="privacy-stat">
                <span>Yours, by design</span>
                <strong>On this device.</strong>
                <small>No account. No client data upload.</small>
              </div>
            </section>
            <section className="library">
              <div className="library-toolbar">
                <div
                  className="filters"
                  role="group"
                  aria-label="Filter estimates"
                >
                  {[
                    ["active", "All active"],
                    ["drafts", "Drafts"],
                    ["finalized", "Finalized"],
                    ["archived", "Archive"],
                  ].map(([key, label]) => (
                    <button
                      key={key}
                      className={filter === key ? "active" : ""}
                      onClick={() => setFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <input
                  className="search"
                  aria-label="Search estimates"
                  placeholder="Search estimates or clients"
                  maxLength={80}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {shown.length ? (
                <div className="estimate-table-wrap">
                  <table className="estimate-table">
                    <thead>
                      <tr>
                        <th>Estimate</th>
                        <th>Client</th>
                        <th>Status</th>
                        <th>Total</th>
                        <th>Updated</th>
                        <th>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((r) => {
                        const d = r.draft ?? r.finals.at(-1)!.draft;
                        let amount = "Incomplete draft";
                        try {
                          amount = money(calculate(d).total, d.currency);
                        } catch {}
                        return (
                          <tr key={r.id}>
                            <td>
                              <button
                                className="estimate-title"
                                disabled={busy}
                                onClick={() => open(r.id)}
                              >
                                <strong>
                                  {d.title || "Untitled estimate"}
                                </strong>
                                <span>
                                  {r.number}
                                  {r.sample ? " · Sample" : ""}
                                  {r.finals.length
                                    ? " · " +
                                      r.finals.length +
                                      " final version" +
                                      (r.finals.length === 1 ? "" : "s")
                                    : ""}
                                </span>
                              </button>
                            </td>
                            <td>{d.client || "Client not added"}</td>
                            <td>
                              <span
                                className={
                                  "badge " +
                                  (r.archived
                                    ? "archived"
                                    : r.draft
                                      ? "draft"
                                      : "final")
                                }
                              >
                                {r.archived
                                  ? "Archived"
                                  : r.draft
                                    ? r.finals.length
                                      ? "Revision draft"
                                      : "Draft"
                                    : "Finalized"}
                              </span>
                            </td>
                            <td className="amount">{amount}</td>
                            <td className="date-cell">
                              {new Date(r.updatedAt).toLocaleDateString(
                                "en-GB",
                                {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                },
                              )}
                            </td>
                            <td>
                              <div className="row-actions">
                                {r.archived ? (
                                  <>
                                    <button
                                      disabled={busy}
                                      onClick={() => archive(r, false)}
                                    >
                                      Restore
                                    </button>
                                    <button
                                      className="delete-link"
                                      disabled={busy}
                                      onClick={() => remove(r)}
                                    >
                                      Delete
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    disabled={busy}
                                    onClick={() => archive(r, true)}
                                  >
                                    Archive
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-state">
                  <div className="empty-mark">
                    <span />
                    <span />
                    <span />
                  </div>
                  <h2>
                    {search || filter !== "active"
                      ? "No estimates in this view."
                      : "Your next project starts here."}
                  </h2>
                  <p>
                    {search || filter !== "active"
                      ? "Try another filter or search term."
                      : "Create your first estimate, or explore a sample to see the complete workflow."}
                  </p>
                  {!search && filter === "active" && (
                    <button className="primary" onClick={() => create()}>
                      Create your first estimate
                    </button>
                  )}
                </div>
              )}
              <div className="library-footer">
                <span>
                  {w.records.length} of {LIMITS.records} estimates · Archived
                  records are retained.
                </span>
                <button onClick={() => navigate("backup")}>
                  Manage backups
                </button>
              </div>
            </section>
          </>
        )}
        {view === "editor" && record && (
          <>
            <section className="editor-heading">
              <div>
                <button
                  className="back-link"
                  disabled={busy}
                  onClick={() => navigate("estimates")}
                >
                  All estimates
                </button>
                <div className="title-with-badge">
                  <h1>{record.number}</h1>
                  <span
                    className={
                      "badge " +
                      (record.archived ? "archived" : draft ? "draft" : "final")
                    }
                  >
                    {record.archived
                      ? "Archived"
                      : draft
                        ? "Draft"
                        : "Finalized"}
                  </span>
                  {record.sample && (
                    <span className="badge sample">Synthetic sample</span>
                  )}
                </div>
                <p>
                  {dirty
                    ? "Unsaved changes in this tab."
                    : "Saved on this device."}
                  {record.finals.length
                    ? " Earlier final versions are preserved."
                    : ""}
                </p>
              </div>
              {draft && !record.archived && (
                <div className="heading-actions">
                  <button
                    className="secondary"
                    disabled={busy || !dirty}
                    onClick={() => void save()}
                  >
                    Save draft
                  </button>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      setConfirm({
                        title: "Finalize this estimate?",
                        description:
                          "We will validate the details, prepare the PDF and save a read-only final version. Later changes require a new revision.",
                        button: "Finalize & download PDF",
                        action: issue,
                      })
                    }
                  >
                    Finalize estimate
                  </button>
                </div>
              )}
            </section>
            {draft && !record.archived ? (
              <div className="editor-grid">
                <div className="editor-form">
                  <section className="form-card">
                    <div className="card-heading">
                      <h2>The project</h2>
                      <span>Make the scope easy to understand.</span>
                    </div>
                    <label>
                      Estimate title
                      <input
                        aria-label="Estimate title"
                        maxLength={100}
                        value={draft.title}
                        onChange={(e) => change("title", e.target.value)}
                        placeholder="Website design & implementation"
                      />
                    </label>
                    <div className="field-grid">
                      <label>
                        Currency
                        <select
                          aria-label="Currency"
                          value={draft.currency}
                          onChange={(e) =>
                            change(
                              "currency",
                              e.target.value as Draft["currency"],
                            )
                          }
                        >
                          {["USD", "EUR", "GBP", "UAH"].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Valid until
                        <input
                          aria-label="Valid until"
                          type="date"
                          value={draft.validUntil}
                          onChange={(e) => change("validUntil", e.target.value)}
                        />
                      </label>
                    </div>
                  </section>
                  <section className="form-card">
                    <div className="card-heading">
                      <h2>Prepared for</h2>
                      <span>Client information appears on the PDF.</span>
                    </div>
                    <div className="field-grid">
                      <label>
                        Client name
                        <input
                          aria-label="Client name"
                          maxLength={70}
                          value={draft.client}
                          onChange={(e) => change("client", e.target.value)}
                          placeholder="Client or company"
                        />
                      </label>
                      <label>
                        Client email <small>optional</small>
                        <input
                          aria-label="Client email"
                          maxLength={150}
                          type="email"
                          value={draft.email}
                          onChange={(e) => change("email", e.target.value)}
                        />
                      </label>
                    </div>
                    <label>
                      Client address <small>optional</small>
                      <textarea
                        aria-label="Client address"
                        maxLength={300}
                        rows={2}
                        value={draft.address}
                        onChange={(e) => change("address", e.target.value)}
                      />
                    </label>
                  </section>
                  <section className="form-card">
                    <div className="card-heading">
                      <h2>Scope & pricing</h2>
                      <span>Line amounts round to the nearest minor unit.</span>
                    </div>
                    <div className="line-items">
                      {draft.items.map((r, i) => (
                        <div className="line-item" key={r.id}>
                          <div className="line-description">
                            <label>
                              Description
                              <input
                                aria-label={"Line " + (i + 1) + " description"}
                                maxLength={160}
                                value={r.description}
                                onChange={(e) =>
                                  changeLine(
                                    r.id,
                                    "description",
                                    e.target.value,
                                  )
                                }
                                placeholder="Describe a deliverable or service"
                              />
                            </label>
                            <button
                              className="icon-button"
                              aria-label={"Remove line " + (i + 1)}
                              disabled={draft.items.length === 1}
                              onClick={() =>
                                change(
                                  "items",
                                  draft.items.filter((x) => x.id !== r.id),
                                )
                              }
                            >
                              ×
                            </button>
                          </div>
                          <div className="line-numbers">
                            <label>
                              Quantity
                              <input
                                aria-label={"Line " + (i + 1) + " quantity"}
                                inputMode="decimal"
                                maxLength={24}
                                value={r.quantity}
                                onChange={(e) =>
                                  changeLine(r.id, "quantity", e.target.value)
                                }
                              />
                            </label>
                            <label>
                              Unit
                              <input
                                aria-label={"Line " + (i + 1) + " unit"}
                                maxLength={20}
                                value={r.unit}
                                onChange={(e) =>
                                  changeLine(r.id, "unit", e.target.value)
                                }
                                placeholder="hours"
                              />
                            </label>
                            <label>
                              Unit price
                              <input
                                aria-label={"Line " + (i + 1) + " price"}
                                inputMode="decimal"
                                maxLength={24}
                                value={r.price}
                                onChange={(e) =>
                                  changeLine(r.id, "price", e.target.value)
                                }
                              />
                            </label>
                            <div className="line-amount">
                              <span>Line total</span>
                              <strong>
                                {totals
                                  ? money(totals.lines[i], draft.currency)
                                  : "—"}
                              </strong>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      className="add-line"
                      disabled={draft.items.length >= LIMITS.lines}
                      onClick={() =>
                        change("items", [
                          ...draft.items,
                          {
                            id: crypto.randomUUID(),
                            description: "",
                            quantity: "1",
                            unit: "item",
                            price: "0.00",
                          },
                        ])
                      }
                    >
                      Add line item
                    </button>
                    <div className="field-grid pricing-options">
                      <label>
                        Discount (%)
                        <input
                          aria-label="Discount percent"
                          inputMode="decimal"
                          maxLength={20}
                          value={draft.discount}
                          onChange={(e) => change("discount", e.target.value)}
                        />
                      </label>
                      <label>
                        Tax (%)
                        <input
                          aria-label="Tax percent"
                          inputMode="decimal"
                          maxLength={20}
                          value={draft.tax}
                          onChange={(e) => change("tax", e.target.value)}
                        />
                      </label>
                    </div>
                    <p className="field-note">
                      Tax is your entered percentage on the discounted subtotal.
                      ScopeMint does not determine applicable taxes.
                    </p>
                  </section>
                  <section className="form-card">
                    <div className="card-heading">
                      <h2>Notes & scope</h2>
                      <span>Optional details to accompany the estimate.</span>
                    </div>
                    <label className="sr-only" htmlFor="notes">
                      Notes
                    </label>
                    <textarea
                      id="notes"
                      aria-label="Notes"
                      rows={5}
                      maxLength={1500}
                      value={draft.notes}
                      onChange={(e) => change("notes", e.target.value)}
                      placeholder="Describe deliverables, timing or any terms you have agreed."
                    />
                  </section>
                </div>
                <aside className="summary">
                  <span className="eyebrow">ESTIMATE SUMMARY</span>
                  <h2>{draft.title || "Untitled estimate"}</h2>
                  <p className="summary-client">
                    For {draft.client || "your client"}
                  </p>
                  <div className="summary-issuer">
                    <span>Prepared by</span>
                    <strong>
                      {record.sample
                        ? sampleProfile.name
                        : w.profile.name || "Add your business details"}
                    </strong>
                    <button
                      disabled={busy}
                      onClick={() => navigate("business")}
                    >
                      Business details
                    </button>
                  </div>
                  {totals ? (
                    <>
                      <dl>
                        <div>
                          <dt>Subtotal</dt>
                          <dd>{money(totals.subtotal, draft.currency)}</dd>
                        </div>
                        <div>
                          <dt>Discount ({draft.discount}%)</dt>
                          <dd>− {money(totals.discount, draft.currency)}</dd>
                        </div>
                        <div>
                          <dt>Tax ({draft.tax}%)</dt>
                          <dd>{money(totals.tax, draft.currency)}</dd>
                        </div>
                      </dl>
                      <div className="grand-total">
                        <span>Total</span>
                        <strong data-testid="estimate-total">
                          {money(totals.total, draft.currency)}
                        </strong>
                      </div>
                    </>
                  ) : (
                    <p className="calculation-error" role="status">
                      {calculationError}
                    </p>
                  )}
                  <div className="summary-policy">
                    <strong>A clear final version.</strong>
                    <p>
                      Finalizing saves the details, business information and
                      calculation together. Your PDF stays tied to that version.
                    </p>
                  </div>
                  <span className="summary-note">
                    No email is sent automatically. Download the PDF and share
                    it using your preferred channel.
                  </span>
                </aside>
              </div>
            ) : (
              <section className="final-card">
                <div className="final-hero">
                  <span className="final-seal">✓</span>
                  <div>
                    <span className="eyebrow">A CLEAR RECORD OF THE WORK</span>
                    <h2>
                      {record.finals.at(-1)?.draft.title ||
                        record.draft?.title ||
                        "Archived draft"}
                    </h2>
                    <p>
                      {record.finals.length
                        ? "Final versions are read-only here. Create a revision when the scope changes."
                        : "This draft is archived. Restore it to continue editing."}
                    </p>
                  </div>
                  {!record.archived && record.finals.length > 0 && (
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        !!record.draft ||
                        record.finals.length >= LIMITS.versions
                      }
                      onClick={() => revision(record)}
                    >
                      Create revision
                    </button>
                  )}
                </div>
                <div className="version-list">
                  {[...record.finals].reverse().map((f) => (
                    <article key={f.id}>
                      <div>
                        <span className="badge final">Version {f.version}</span>
                        <h3>{f.draft.client}</h3>
                        <p>
                          Finalized{" "}
                          {new Date(f.issuedAt).toLocaleString("en-GB")} ·{" "}
                          {f.profile.name}
                        </p>
                      </div>
                      <strong>{money(f.totals.total, f.draft.currency)}</strong>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => void exportPDF(record, f)}
                      >
                        Download PDF v{f.version}
                      </button>
                    </article>
                  ))}
                </div>
                {record.archived && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => archive(record, false)}
                  >
                    Restore estimate
                  </button>
                )}
              </section>
            )}
            {record.finals.length > 0 && draft && (
              <section className="previous-versions">
                <h2>Previous final versions</h2>
                <p>Your current draft has not changed these documents.</p>
                <div>
                  {[...record.finals].reverse().map((f) => (
                    <button
                      key={f.id}
                      className="secondary"
                      disabled={busy}
                      onClick={() => void exportPDF(record, f)}
                    >
                      Download PDF v{f.version}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {view === "business" && profile && (
          <>
            <section className="page-heading compact">
              <div>
                <span className="eyebrow">YOUR BUSINESS DETAILS</span>
                <h1>Make it unmistakably yours.</h1>
                <p>
                  These details are copied into each new final version. Earlier
                  PDFs keep their original information.
                </p>
              </div>
            </section>
            <section className="settings-card">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const clean = ProfileSchema.parse(profile);
                    await write((n) => {
                      n.profile = copy(clean);
                    });
                    setDirty(false);
                    setNotice("Business details saved on this device.");
                  });
                }}
              >
                <div className="field-grid">
                  <label>
                    Business name
                    <input
                      aria-label="Business name"
                      maxLength={70}
                      value={profile.name}
                      onChange={(e) => {
                        setProfile({ ...profile, name: e.target.value });
                        setDirty(true);
                      }}
                      placeholder="Your studio or business"
                    />
                  </label>
                  <label>
                    Business email
                    <input
                      aria-label="Business email"
                      type="email"
                      maxLength={150}
                      value={profile.email}
                      onChange={(e) => {
                        setProfile({ ...profile, email: e.target.value });
                        setDirty(true);
                      }}
                      placeholder="you@yourbusiness.com"
                    />
                  </label>
                </div>
                <label>
                  Address
                  <textarea
                    aria-label="Business address"
                    rows={3}
                    maxLength={300}
                    value={profile.address}
                    onChange={(e) => {
                      setProfile({ ...profile, address: e.target.value });
                      setDirty(true);
                    }}
                  />
                </label>
                <label>
                  Website <small>optional, printed as text</small>
                  <input
                    aria-label="Business website"
                    maxLength={150}
                    value={profile.website}
                    onChange={(e) => {
                      setProfile({ ...profile, website: e.target.value });
                      setDirty(true);
                    }}
                    placeholder="yourbusiness.com"
                  />
                </label>
                <div className="settings-footer">
                  <p>
                    {dirty
                      ? "Unsaved business details."
                      : "Saved on this device."}
                  </p>
                  <button className="primary" disabled={busy || !dirty}>
                    Save business details
                  </button>
                </div>
              </form>
            </section>
          </>
        )}
        {view === "backup" && (
          <>
            <section className="page-heading compact">
              <div>
                <span className="eyebrow">BACKUP & PRIVACY</span>
                <h1>Your work stays with you.</h1>
                <p>
                  ScopeMint stores estimates in this browser using IndexedDB.
                  Make regular backups before clearing browser data or changing
                  devices.
                </p>
              </div>
            </section>
            <div className="backup-grid">
              <section className="settings-card">
                <span className="card-symbol">↓</span>
                <h2>Download a workspace backup</h2>
                <p>
                  Includes business details, drafts, archived estimates and
                  every final version. The JSON file is unencrypted; keep it
                  somewhere private.
                </p>
                <div className="backup-count">
                  <strong>{w.records.length}</strong> estimates ·{" "}
                  <strong>
                    {w.records.reduce((n, r) => n + r.finals.length, 0)}
                  </strong>{" "}
                  final versions
                </div>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    download(
                      backupText(w),
                      "scopemint-backup.json",
                      "application/json",
                    );
                    setNotice(
                      "Backup prepared. Keep the downloaded JSON file safe.",
                    );
                  }}
                >
                  Download backup
                </button>
              </section>
              <section className="settings-card">
                <span className="card-symbol">↑</span>
                <h2>Restore a workspace</h2>
                <p>
                  Choose a ScopeMint backup. We validate its structure and
                  calculations before offering to replace the workspace on this
                  browser.
                </p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => file.current?.click()}
                >
                  Choose backup file
                </button>
                <input
                  ref={file}
                  className="hidden-file"
                  type="file"
                  accept=".json,application/json"
                  aria-label="Restore backup file"
                  onChange={(e) => void importFile(e.target.files?.[0])}
                />
              </section>
              <section className="settings-card">
                <span className="card-symbol">▣</span>
                <h2>Storage & offline use</h2>
                <p>
                  {offlineReady
                    ? "The app files are cached for offline use on this browser."
                    : offlineUnavailable
                      ? "Offline caching is unavailable in this browser. You can use online mode, or open a compatible browser."
                      : "Keep this tab open online until the offline-ready indicator appears."}{" "}
                  Browser storage may be cleared by you or your browser; a
                  backup is still necessary.
                </p>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const granted = await navigator.storage?.persist?.();
                      setNotice(
                        granted
                          ? "Persistent storage granted by this browser. Continue making backups."
                          : "Persistent storage was not granted. Regular downloadable backups remain your recovery path.",
                      );
                    })
                  }
                >
                  Request persistent storage
                </button>
                {installEvent ? (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await installEvent.prompt();
                        setInstallEvent(null);
                      })
                    }
                  >
                    Install ScopeMint
                  </button>
                ) : (
                  <span className="field-note">
                    You can install the app using your browser’s app-install
                    menu when supported.
                  </span>
                )}
              </section>
              <section className="settings-card privacy-card">
                <span className="eyebrow">A SMALL, CLEAR PRIVACY BOUNDARY</span>
                <h2>No account. No data sync.</h2>
                <p>
                  Estimate fields stay in IndexedDB on this origin. The app has
                  no analytics, uploads, payment collection or client-data API.
                  Opening the site still requests its static files from the
                  hosting provider.
                </p>
                <p>
                  Backups and PDFs leave the browser only when you download or
                  share them. Anyone with access to this browser profile may
                  access its workspace.
                </p>
              </section>
            </div>
          </>
        )}
        {view === "help" && (
          <>
            <section className="page-heading compact">
              <div>
                <span className="eyebrow">SCOPEmINT / VERSION 1.0</span>
                <h1>A complete path from scope to PDF.</h1>
                <p>
                  A focused tool for individual freelancers and small studios
                  preparing their own estimates.
                </p>
              </div>
            </section>
            <section className="help-grid">
              {[
                [
                  "Add your business",
                  "Save your name, contact email and optional address in Business details. Samples use a separate fictional business and do not overwrite your profile.",
                ],
                [
                  "Build the scope",
                  "Create an estimate, choose one of four two-decimal currencies, and enter up to 20 line items. Quantities support three decimal places; unit prices support two.",
                ],
                [
                  "Check the calculation",
                  "Each line rounds half up to a minor unit. Discount applies to the subtotal; your entered tax percentage applies after discount. There is no currency conversion or tax-rule engine.",
                ],
                [
                  "Finalize and share",
                  "Finalizing validates required fields and PDF text, saves a read-only snapshot and downloads the PDF. You decide how to send it. No email or client acceptance is implied.",
                ],
                [
                  "Revise with history",
                  "Create a revision from a final estimate. Earlier versions retain their business details, scope and totals. Each estimate supports up to ten final versions.",
                ],
                [
                  "Keep a backup",
                  "Download an unencrypted JSON backup regularly. Restoring is validated and replaces the local workspace only after your confirmation. Cloud backup and cross-device sync are not part of this product.",
                ],
              ].map(([title, body]) => (
                <article key={title}>
                  <h2>{title}</h2>
                  <p>{body}</p>
                </article>
              ))}
            </section>
            <section className="help-limits">
              <h2>Clear product limits</h2>
              <p>
                50 stored estimates, 20 lines per estimate, 10 final versions
                per estimate, 4 MiB workspace backups, and up to 20 PDF pages.
                Subtotal and total are limited to 100,000,000.00. USD, EUR, GBP
                and UAH use two decimal places. PDF text supports the bundled
                Noto Sans glyph set, including Latin, Greek and Cyrillic;
                unsupported characters are refused before finalizing.
              </p>
              <p>
                Final versions are read-only in the editor. Local data and
                editable backup files are not cryptographically signed or
                tamper-proof. Offline use requires a successful first online
                load. Browser data does not automatically follow you to another
                device or hosting origin.
              </p>
              <a
                className="text-link"
                href="https://github.com/SemmAlexx/scopemint"
                target="_blank"
                rel="noreferrer"
              >
                Source, setup and verification
              </a>
            </section>
          </>
        )}
        <footer className="app-footer">
          <span>
            ScopeMint <b>1.0</b> · Clear estimates. Kept close.
          </span>
          <span>
            {busy
              ? "Working…"
              : dirty
                ? "Unsaved changes"
                : offlineReady
                  ? "Ready on this device"
                  : offlineUnavailable
                    ? "Online mode"
                    : "Online setup in progress"}
          </span>
        </footer>
      </main>
      {confirm && (
        <Modal
          title={confirm.title}
          onClose={() => {
            if (!busy) setConfirm(null);
          }}
        >
          <p>{confirm.description}</p>
          <div className="modal-actions">
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setConfirm(null)}
            >
              Cancel
            </button>
            <button
              className={confirm.danger ? "danger" : "primary"}
              disabled={busy}
              onClick={() => {
                const action = confirm.action;
                setConfirm(null);
                void action();
              }}
            >
              {confirm.button}
            </button>
          </div>
        </Modal>
      )}
      {restore && (
        <Modal
          title="Review workspace restore"
          onClose={() => setRestore(null)}
        >
          <p>
            This backup contains{" "}
            <strong>{restore.records.length} estimates</strong> and{" "}
            <strong>
              {restore.records.reduce((n, r) => n + r.finals.length, 0)} final
              versions
            </strong>
            .
          </p>
          <p>
            Restoring replaces the current{" "}
            <strong>{w.records.length} estimates</strong> on this browser. It
            does not merge records.
          </p>
          <button
            className="secondary"
            onClick={() =>
              download(
                backupText(w),
                "scopemint-before-restore.json",
                "application/json",
              )
            }
          >
            Download current backup
          </button>
          <label className="restore-ack">
            <input
              type="checkbox"
              aria-label="I saved a backup"
              checked={restoreAck}
              onChange={(e) => setRestoreAck(e.target.checked)}
            />
            <span>I saved a backup of any current work I need.</span>
          </label>
          <div className="modal-actions">
            <button className="secondary" onClick={() => setRestore(null)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={!restoreAck || busy}
              onClick={() => void doRestore()}
            >
              Replace workspace
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
