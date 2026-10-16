"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

type Member = {
  id: number;
  name: string;
  handle: string;
  initials: string;
  color: string;
  completed: number;
  status: string;
  isOwner: boolean;
};

type Activity = {
  id: number;
  memberName: string;
  initials: string;
  color: string;
  action: string;
  problem: string;
  difficulty: string;
  createdAt: string;
};

type DashboardData = {
  party: {
    id: number;
    name: string;
    description: string;
    weeklyGoal: number;
    deadline: string;
    reward: string;
    consequence: string;
    leetcodeHandle: string;
  };
  currentUser: Member;
  members: Member[];
  activities: Activity[];
  totalCompleted: number;
  streak: number;
  daysLeft: number;
};

const difficultyClass = (difficulty: string) =>
  difficulty === "Hard" ? "hard" : difficulty === "Medium" ? "medium" : "easy";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop">
      <button className="modal-dismiss-layer" type="button" onClick={onClose} aria-label="Close dialog" />
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close dialog">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"checkin" | "invite" | "edit" | "members" | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (!response.ok) throw new Error("Could not load your party.");
      setData((await response.json()) as DashboardData);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Could not load your party.");
        return response.json() as Promise<DashboardData>;
      })
      .then((dashboard) => { if (active) setData(dashboard); })
      .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : "Something went wrong."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const flash = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  };

  const submitAction = async (body: Record<string, unknown>, successMessage: string) => {
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save that change.");
      await loadDashboard();
      setModal(null);
      flash(successMessage);
    } catch (requestError) {
      flash(requestError instanceof Error ? requestError.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <main className="loading-screen"><div className="loader-mark">CC</div><p>Loading your crew…</p></main>;
  }

  if (!data) {
    return <main className="loading-screen"><div className="loader-mark">!</div><h1>We couldn’t load CodeCrew</h1><p>{error}</p><button className="primary-button" onClick={() => void loadDashboard()}>Try again</button></main>;
  }

  const { party, currentUser, members, activities } = data;
  const progress = Math.min(100, Math.round((currentUser.completed / party.weeklyGoal) * 100));
  const teamTarget = party.weeklyGoal * members.length;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#top" aria-label="CodeCrew home"><span className="brand-mark">C</span><span>CodeCrew</span></a>
        <nav aria-label="Primary navigation">
          <a className="nav-item active" href="#top"><span>⌂</span> Dashboard</a>
          <a className="nav-item" href="#party"><span>♟</span> My party</a>
          <a className="nav-item" href="#progress"><span>↗</span> Progress</a>
          <a className="nav-item" href="#activity"><span>≋</span> Activity</a>
        </nav>
        <div className="sidebar-spacer" />
        <button className="nav-item nav-button" type="button" onClick={() => setModal("members")}><span>⚙</span> Manage party</button>
        <div className="sidebar-profile">
          <div className="avatar coral">{currentUser.initials}</div>
          <div><strong>{currentUser.name}</strong><small>@{currentUser.handle}</small></div>
          <span className="more">•••</span>
        </div>
      </aside>

      <main className="main" id="top">
        <header className="topbar">
          <button className="mobile-brand" aria-label="Open navigation"><span className="brand-mark">C</span></button>
          <div className="eyebrow">GOOD AFTERNOON, {currentUser.name.split(" ")[0].toUpperCase()}</div>
          <div className="top-actions">
            <button className="secondary-button compact" type="button" onClick={() => setModal("invite")}>＋ Invite</button>
            <button className="primary-button compact" type="button" onClick={() => setModal("checkin")}>✓ Check in</button>
          </div>
        </header>

        <section className="hero" id="party">
          <div className="hero-copy">
            <span className="live-pill"><i /> ACTIVE PARTY</span>
            <h1>{party.name}</h1>
            <p>{party.description}</p>
            <div className="member-stack" aria-label={`${members.length} party members`}>
              {members.slice(0, 4).map((member) => <span key={member.id} className="avatar mini" style={{ background: member.color }}>{member.initials}</span>)}
              <span className="member-count">{members.length} members</span>
            </div>
          </div>
          <div className="hero-deadline">
            <span>CHALLENGE ENDS IN</span>
            <strong>{data.daysLeft}</strong>
            <span>DAYS</span>
            <button type="button" onClick={() => setModal("edit")}>Edit party →</button>
          </div>
        </section>

        <section className="stats-grid" id="progress" aria-label="Progress overview">
          <article className="stat-card progress-card">
            <div><span className="card-label">YOUR WEEK</span><h2>Keep the streak alive.</h2><p>{party.weeklyGoal - currentUser.completed > 0 ? `${party.weeklyGoal - currentUser.completed} more to hit your goal` : "Weekly goal complete — nice work"}</p></div>
            <div className="progress-ring" style={{ "--progress": `${progress * 3.6}deg` } as React.CSSProperties}>
              <div><strong>{currentUser.completed}</strong><span>of {party.weeklyGoal}</span></div>
            </div>
          </article>
          <article className="stat-card streak-card"><div className="streak-icon">↯</div><div><span className="card-label">CURRENT STREAK</span><strong>{data.streak} days</strong><p>Personal best: 12 days</p></div></article>
          <article className="stat-card team-card"><div className="team-icon">◎</div><div><span className="card-label">TEAM TOTAL</span><strong>{data.totalCompleted} <small>problems</small></strong><p>{Math.max(0, teamTarget - data.totalCompleted)} away from the crew goal</p></div></article>
        </section>

        <div className="content-grid">
          <section className="panel activity-panel" id="activity">
            <div className="section-heading"><div><span className="card-label">THE FEED</span><h2>Party activity</h2></div><button className="text-button" type="button" onClick={() => setModal("checkin")}>Add yours ＋</button></div>
            <div className="feed">
              {activities.map((activity, index) => (
                <article className="feed-item" key={activity.id}>
                  <div className="avatar" style={{ background: activity.color }}>{activity.initials}</div>
                  <div className="feed-copy">
                    <p><strong>{activity.memberName}</strong> {activity.action}</p>
                    <div className="problem-row"><span className="problem-icon">{index % 2 === 0 ? "✓" : "↗"}</span><strong>{activity.problem}</strong><span className={`difficulty ${difficultyClass(activity.difficulty)}`}>{activity.difficulty}</span></div>
                    <small>{new Date(activity.createdAt).toLocaleDateString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</small>
                  </div>
                  <button className="cheer" type="button" aria-label={`Cheer ${activity.memberName}`} onClick={() => flash(`You cheered ${activity.memberName}!`)}>＋1</button>
                </article>
              ))}
            </div>
          </section>

          <aside className="right-column">
            <section className="panel pact-card">
              <div className="section-heading"><div><span className="card-label">THE PACT</span><h2>What’s at stake</h2></div><button className="icon-button small" type="button" onClick={() => setModal("edit")} aria-label="Edit pact">✎</button></div>
              <div className="pact-item reward"><span>★</span><div><small>IF WE WIN</small><strong>{party.reward}</strong></div></div>
              <div className="pact-item consequence"><span>↓</span><div><small>IF WE MISS</small><strong>{party.consequence}</strong></div></div>
              <p className="deadline-note">Deadline · {new Date(`${party.deadline}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</p>
            </section>

            <section className="panel crew-card">
              <div className="section-heading"><div><span className="card-label">YOUR CREW</span><h2>Party members</h2></div><button className="text-button" type="button" onClick={() => setModal("members")}>Manage</button></div>
              <div className="crew-list">
                {members.map((member) => (
                  <div className="crew-row" key={member.id}>
                    <div className="avatar" style={{ background: member.color }}>{member.initials}</div>
                    <div><strong>{member.name}{member.isOwner ? " (you)" : ""}</strong><small>{member.status}</small></div>
                    <b>{member.completed}/{party.weeklyGoal}</b>
                  </div>
                ))}
              </div>
              <button className="wide-secondary" type="button" onClick={() => setModal("invite")}>＋ Invite a friend</button>
            </section>

            <section className="leetcode-card">
              <div className="lc-mark">LC</div><div><span className="card-label">LEETCODE</span><h3>{party.leetcodeHandle ? `Connected as ${party.leetcodeHandle}` : "Connect your account"}</h3><p>{party.leetcodeHandle ? "Your profile is ready for quick check-ins." : "Add your handle to make check-ins faster."}</p></div>
              <button type="button" aria-label="Connect LeetCode" onClick={() => void submitAction({ action: "connect", handle: party.leetcodeHandle || "alexcodes" }, "LeetCode account connected")}>→</button>
            </section>
          </aside>
        </div>
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}

      {modal === "checkin" && <Modal title="Log a LeetCode check-in" onClose={() => setModal(null)}><CheckinForm saving={saving} onSubmit={(values) => void submitAction({ action: "checkin", ...values }, "Check-in added to the feed")} /></Modal>}
      {modal === "invite" && <Modal title="Invite someone to your crew" onClose={() => setModal(null)}><InviteForm saving={saving} onSubmit={(values) => void submitAction({ action: "invite", ...values }, "New crewmate invited")} /></Modal>}
      {modal === "edit" && <Modal title="Edit party pact" onClose={() => setModal(null)}><EditPartyForm party={party} saving={saving} onSubmit={(values) => void submitAction({ action: "edit", ...values }, "Party pact updated")} /></Modal>}
      {modal === "members" && <Modal title="Manage party members" onClose={() => setModal(null)}><div className="manage-list">{members.map((member) => <div key={member.id}><div className="avatar" style={{ background: member.color }}>{member.initials}</div><span><strong>{member.name}</strong><small>@{member.handle}</small></span>{member.isOwner ? <em>Owner</em> : <button type="button" disabled={saving} onClick={() => void submitAction({ action: "kick", memberId: member.id }, `${member.name} removed from the party`)}>Remove</button>}</div>)}</div></Modal>}
    </div>
  );
}

function CheckinForm({ saving, onSubmit }: { saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Problem name<input name="problem" required placeholder="e.g. Two Sum" /></label><div className="form-row"><label>Difficulty<select name="difficulty" defaultValue="Medium"><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label>Result<select name="result" defaultValue="solved"><option value="solved">Solved</option><option value="attempted">Attempted</option></select></label></div><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Share check-in"}</button></form>;
}

function InviteForm({ saving, onSubmit }: { saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Name<input name="name" required placeholder="Teammate’s name" /></label><label>LeetCode handle<input name="handle" required placeholder="leetcode_username" /></label><label>Email<input name="email" type="email" required placeholder="friend@example.com" /></label><p className="form-help">For this MVP, the invitation adds them to your party immediately.</p><button className="primary-button" disabled={saving}>{saving ? "Inviting…" : "Send invitation"}</button></form>;
}

function EditPartyForm({ party, saving, onSubmit }: { party: DashboardData["party"]; saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Party name<input name="name" defaultValue={party.name} required /></label><label>Mission<textarea name="description" defaultValue={party.description} required /></label><div className="form-row"><label>Problems per week<input name="weeklyGoal" type="number" min="1" max="50" defaultValue={party.weeklyGoal} required /></label><label>Deadline<input name="deadline" type="date" defaultValue={party.deadline} required /></label></div><label>Reward<input name="reward" defaultValue={party.reward} required /></label><label>Consequence<input name="consequence" defaultValue={party.consequence} required /></label><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save party pact"}</button></form>;
}
