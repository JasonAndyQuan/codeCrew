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
  isCurrent: boolean;
  membershipStatus: string;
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
  needsOnboarding: false;
  party: {
    id: number;
    name: string;
    description: string;
    weeklyGoal: number;
    deadline: string;
    reward: string;
    consequence: string;
    leetcodeHandle: string;
    isOwner: boolean;
  };
  currentUser: Member;
  members: Member[];
  activities: Activity[];
  totalCompleted: number;
  streak: number;
  daysLeft: number;
};

type Invitation = {
  memberId: number;
  partyName: string;
  description: string;
  ownerName: string;
  createdAt: string;
};

type OnboardingData = {
  needsOnboarding: true;
  user: AuthUser;
  invitations: Invitation[];
};

type DashboardResponse = DashboardData | OnboardingData;

type ActionResult = {
  error?: string;
  sync?: {
    username: string;
    imported: number;
    recentFound: number;
    solvedCount: number;
    ranking: number | null;
  };
};

type AuthUser = {
  id: string;
  name: string;
  email: string;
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

function AuthScreen({ onAuthenticated }: { onAuthenticated: (user: AuthUser) => Promise<void> }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setAuthError("");
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(`/api/auth/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = (await response.json()) as { user?: AuthUser; error?: string };
      if (!response.ok || !result.user) throw new Error(result.error ?? "Authentication failed.");
      await onAuthenticated(result.user);
    } catch (requestError) {
      setAuthError(requestError instanceof Error ? requestError.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setAuthError("");
  };

  return (
    <main className="auth-shell">
      <section className="auth-story" aria-label="About CodeCrew">
        <div className="auth-brand"><span className="brand-mark">C</span><span>CodeCrew</span></div>
        <div className="auth-story-copy">
          <span className="auth-kicker">SOCIAL INTERVIEW PREP</span>
          <h1>The coding grind is better together.</h1>
          <p>Make a pact, track accepted solutions, and keep your crew accountable through interview season.</p>
          <div className="auth-proof"><span>✓</span><span>Persistent accounts</span><span>✓</span><span>Private password hashing</span><span>✓</span><span>7-day sessions</span></div>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "active" : ""} onClick={() => switchMode("register")}>Create account</button>
            <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => switchMode("login")}>Log in</button>
          </div>
          <div className="auth-heading">
            <span>{mode === "register" ? "START YOUR STREAK" : "WELCOME BACK"}</span>
            <h2>{mode === "register" ? "Join your crew" : "Log in to CodeCrew"}</h2>
            <p>{mode === "register" ? "Create a test account to explore the full MVP." : "Use the account you created on this local preview."}</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {mode === "register" && <label>Full name<input name="name" required minLength={2} maxLength={60} autoComplete="name" placeholder="Your full name" /></label>}
            <label>Email address<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" /></label>
            <label>Password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete={mode === "register" ? "new-password" : "current-password"} placeholder="At least 8 characters" /></label>
            {authError && <p className="auth-error" role="alert">{authError}</p>}
            <button className="primary-button auth-submit" disabled={submitting}>{submitting ? (mode === "register" ? "Creating account…" : "Logging in…") : (mode === "register" ? "Create account" : "Log in")}</button>
          </form>
          <p className="auth-footnote">Local testing only. Your password is hashed before it is stored.</p>
        </div>
      </section>
    </main>
  );
}

function OnboardingScreen({ data, onRefresh, onLogout }: { data: OnboardingData; onRefresh: () => Promise<void>; onLogout: () => Promise<void> }) {
  const [submitting, setSubmitting] = useState(false);
  const [onboardingError, setOnboardingError] = useState("");

  const runAction = async (body: Record<string, unknown>) => {
    setSubmitting(true);
    setOnboardingError("");
    try {
      const response = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not save that change.");
      await onRefresh();
    } catch (requestError) {
      setOnboardingError(requestError instanceof Error ? requestError.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const createParty = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    void runAction({ action: "createParty", ...values });
  };

  return (
    <main className="onboarding-shell">
      <header className="onboarding-header">
        <div className="auth-brand dark"><span className="brand-mark">C</span><span>CodeCrew</span></div>
        <div><span>{data.user.name}</span><button type="button" onClick={() => void onLogout()}>Log out</button></div>
      </header>
      <section className="onboarding-intro">
        <span className="auth-kicker">YOUR FIRST PARTY</span>
        <h1>Turn interview prep into a team sport.</h1>
        <p>Create an accountability party, or accept an invitation sent to <strong>{data.user.email}</strong>.</p>
      </section>
      <div className="onboarding-grid">
        <section className="onboarding-card">
          <span className="card-label">CREATE A PARTY</span>
          <h2>Make your pact</h2>
          <p>Set a goal, deadline, and stakes. You can invite teammates after the party is created.</p>
          <form className="form onboarding-form" onSubmit={createParty}>
            <label>Party name<input name="name" required maxLength={80} placeholder="Interview Season" /></label>
            <label>Mission<textarea name="description" required maxLength={220} placeholder="What is your crew working toward?" /></label>
            <div className="form-row"><label>Problems per week<input name="weeklyGoal" type="number" min="1" max="50" defaultValue="5" required /></label><label>Deadline<input name="deadline" type="date" required /></label></div>
            <label>Reward<input name="reward" required maxLength={120} placeholder="Dinner at our favorite spot" /></label>
            <label>Consequence<input name="consequence" required maxLength={120} placeholder="Share weekly screen-time reports" /></label>
            {onboardingError && <p className="auth-error" role="alert">{onboardingError}</p>}
            <button className="primary-button" disabled={submitting}>{submitting ? "Creating party…" : "Create party"}</button>
          </form>
        </section>
        <section className="onboarding-card invitation-card">
          <span className="card-label">INVITATIONS</span>
          <h2>{data.invitations.length ? "Your invites" : "No invitations yet"}</h2>
          {data.invitations.length ? <div className="invitation-list">{data.invitations.map((invitation) => <article key={invitation.memberId}><div className="invitation-icon">CC</div><div><strong>{invitation.partyName}</strong><p>{invitation.description}</p><small>Invited by {invitation.ownerName}</small></div><div className="invitation-actions"><button className="primary-button" type="button" disabled={submitting} onClick={() => void runAction({ action: "acceptInvite", memberId: invitation.memberId })}>Join</button><button className="secondary-button" type="button" disabled={submitting} onClick={() => void runAction({ action: "rejectInvite", memberId: invitation.memberId })}>Decline</button></div></article>)}</div> : <div className="empty-invitations"><div>◎</div><p>Ask a party owner to invite this account’s email address, or create your own party now.</p></div>}
        </section>
      </div>
    </main>
  );
}

export default function Home() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<"checkin" | "invite" | "edit" | "members" | "leetcode" | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (response.status === 401) {
        setAuthUser(null);
        setData(null);
        return;
      }
      if (!response.ok) throw new Error("Could not load your party.");
      setData((await response.json()) as DashboardResponse);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Could not check your session.");
        return response.json() as Promise<{ user: AuthUser | null }>;
      })
      .then(async ({ user }) => {
        if (!active) return;
        setAuthUser(user);
        if (!user) return;
        const dashboardResponse = await fetch("/api/dashboard", { cache: "no-store" });
        if (!dashboardResponse.ok) throw new Error("Could not load your party.");
        const dashboard = (await dashboardResponse.json()) as DashboardResponse;
        if (active) setData(dashboard);
      })
      .catch((requestError: unknown) => { if (active) setError(requestError instanceof Error ? requestError.message : "Something went wrong."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleAuthenticated = useCallback(async (user: AuthUser) => {
    setAuthUser(user);
    setLoading(true);
    await loadDashboard();
  }, [loadDashboard]);

  const logout = async () => {
    setSaving(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setAuthUser(null);
      setData(null);
      setModal(null);
      setError("");
    } finally {
      setSaving(false);
    }
  };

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
      const result = (await response.json()) as ActionResult;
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

  const syncLeetCode = async (values: Record<string, string>) => {
    setSaving(true);
    try {
      const response = await fetch("/api/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncLeetcode", ...values }),
      });
      const result = (await response.json()) as ActionResult;
      if (!response.ok || !result.sync) throw new Error(result.error ?? "Could not sync this LeetCode profile.");
      await loadDashboard();
      setModal(null);
      const imported = result.sync.imported;
      flash(imported ? `Synced ${imported} accepted ${imported === 1 ? "solution" : "solutions"} from @${result.sync.username}` : `@${result.sync.username} is up to date`);
    } catch (requestError) {
      flash(requestError instanceof Error ? requestError.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <main className="loading-screen"><div className="loader-mark">CC</div><p>Loading your crew…</p></main>;
  }

  if (!authUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  if (!data) {
    return <main className="loading-screen"><div className="loader-mark">!</div><h1>We couldn’t load CodeCrew</h1><p>{error}</p><button className="primary-button" onClick={() => void loadDashboard()}>Try again</button></main>;
  }

  if (data.needsOnboarding) {
    return <OnboardingScreen data={data} onRefresh={loadDashboard} onLogout={logout} />;
  }

  const { party, currentUser, members, activities } = data;
  const progress = Math.min(100, Math.round((currentUser.completed / party.weeklyGoal) * 100));
  const activeMembers = members.filter((member) => member.membershipStatus === "active");
  const teamTarget = party.weeklyGoal * activeMembers.length;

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
        {party.isOwner && <button className="nav-item nav-button" type="button" onClick={() => setModal("members")}><span>⚙</span> Manage party</button>}
        <div className="sidebar-profile">
          <div className="avatar coral">{authUser.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}</div>
          <div><strong>{authUser.name}</strong><small>{authUser.email}</small></div>
          <button className="signout-button" type="button" onClick={() => void logout()} disabled={saving}>Log out</button>
        </div>
      </aside>

      <main className="main" id="top">
        <header className="topbar">
          <button className="mobile-brand" aria-label="Open navigation"><span className="brand-mark">C</span></button>
          <div className="eyebrow">GOOD AFTERNOON, {authUser.name.split(" ")[0].toUpperCase()}</div>
          <div className="top-actions">
            {party.isOwner && <button className="secondary-button compact" type="button" onClick={() => setModal("invite")}>＋ Invite</button>}
            <button className="primary-button compact" type="button" onClick={() => setModal("checkin")}>✓ Check in</button>
          </div>
        </header>

        <section className="hero" id="party">
          <div className="hero-copy">
            <span className="live-pill"><i /> ACTIVE PARTY</span>
            <h1>{party.name}</h1>
            <p>{party.description}</p>
            <div className="member-stack" aria-label={`${activeMembers.length} active party members`}>
              {activeMembers.slice(0, 4).map((member) => <span key={member.id} className="avatar mini" style={{ background: member.color }}>{member.initials}</span>)}
              <span className="member-count">{activeMembers.length} active {activeMembers.length === 1 ? "member" : "members"}</span>
            </div>
          </div>
          <div className="hero-deadline">
            <span>CHALLENGE ENDS IN</span>
            <strong>{data.daysLeft}</strong>
            <span>DAYS</span>
            {party.isOwner && <button type="button" onClick={() => setModal("edit")}>Edit party</button>}
          </div>
        </section>

        <section className="stats-grid" id="progress" aria-label="Progress overview">
          <article className="stat-card progress-card">
            <div><span className="card-label">YOUR WEEK</span><h2>Keep the streak alive.</h2><p>{party.weeklyGoal - currentUser.completed > 0 ? `${party.weeklyGoal - currentUser.completed} more to hit your goal` : "Weekly goal complete — nice work"}</p></div>
            <div className="progress-ring" style={{ "--progress": `${progress * 3.6}deg` } as React.CSSProperties}>
              <div><strong>{currentUser.completed}</strong><span>of {party.weeklyGoal}</span></div>
            </div>
          </article>
          <article className="stat-card streak-card"><div className="streak-icon">↯</div><div><span className="card-label">CURRENT STREAK</span><strong>{data.streak} {data.streak === 1 ? "day" : "days"}</strong><p>Consecutive days with accepted solutions</p></div></article>
          <article className="stat-card team-card"><div className="team-icon">◎</div><div><span className="card-label">TEAM TOTAL</span><strong>{data.totalCompleted} <small>problems</small></strong><p>{Math.max(0, teamTarget - data.totalCompleted)} away from the crew goal</p></div></article>
        </section>

        <div className="content-grid">
          <section className="panel activity-panel" id="activity">
            <div className="section-heading"><div><span className="card-label">THE FEED</span><h2>Party activity</h2></div><button className="text-button" type="button" onClick={() => setModal("checkin")}>Add yours ＋</button></div>
            <div className="feed">
              {activities.length ? activities.map((activity, index) => (
                <article className="feed-item" key={activity.id}>
                  <div className="avatar" style={{ background: activity.color }}>{activity.initials}</div>
                  <div className="feed-copy">
                    <p><strong>{activity.memberName}</strong> {activity.action}</p>
                    <div className="problem-row"><span className="problem-icon">{index % 2 === 0 ? "✓" : "↗"}</span><strong>{activity.problem}</strong><span className={`difficulty ${difficultyClass(activity.difficulty)}`}>{activity.difficulty}</span></div>
                    <small>{new Date(activity.createdAt).toLocaleDateString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</small>
                  </div>
                  <button className="cheer" type="button" aria-label={`Cheer ${activity.memberName}`} onClick={() => flash(`You cheered ${activity.memberName}!`)}>＋1</button>
                </article>
              )) : <div className="empty-feed"><span>✓</span><h3>No activity yet</h3><p>Log your first problem or sync a LeetCode account to start the party feed.</p><button className="primary-button compact" type="button" onClick={() => setModal("checkin")}>Log first problem</button></div>}
            </div>
          </section>

          <aside className="right-column">
            <section className="panel pact-card">
              <div className="section-heading"><div><span className="card-label">THE PACT</span><h2>What’s at stake</h2></div>{party.isOwner && <button className="icon-button small" type="button" onClick={() => setModal("edit")} aria-label="Edit pact">✎</button>}</div>
              <div className="pact-item reward"><span>★</span><div><small>IF WE WIN</small><strong>{party.reward}</strong></div></div>
              <div className="pact-item consequence"><span>↓</span><div><small>IF WE MISS</small><strong>{party.consequence}</strong></div></div>
              <p className="deadline-note">Deadline · {new Date(`${party.deadline}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</p>
            </section>

            <section className="panel crew-card">
              <div className="section-heading"><div><span className="card-label">YOUR CREW</span><h2>Party members</h2></div>{party.isOwner && <button className="text-button" type="button" onClick={() => setModal("members")}>Manage</button>}</div>
              <div className="crew-list">
                {members.map((member) => (
                  <div className="crew-row" key={member.id}>
                    <div className="avatar" style={{ background: member.color }}>{member.initials}</div>
                    <div><strong>{member.name}{member.isCurrent ? " (you)" : ""}</strong><small>{member.status}</small></div>
                    <b>{member.completed}/{party.weeklyGoal}</b>
                  </div>
                ))}
              </div>
              {party.isOwner && <button className="wide-secondary" type="button" onClick={() => setModal("invite")}>＋ Invite a friend</button>}
            </section>

            <section className="leetcode-card">
              <div className="lc-mark">LC</div><div><span className="card-label">LEETCODE</span><h3>{party.leetcodeHandle ? `Connected as ${party.leetcodeHandle}` : "Connect your account"}</h3><p>{party.leetcodeHandle ? "Sync recent accepted submissions." : "Import public activity. No password needed."}</p></div>
              <button type="button" aria-label={party.leetcodeHandle ? "Sync LeetCode" : "Connect LeetCode"} onClick={() => setModal("leetcode")}>{party.leetcodeHandle ? "Sync" : "Connect"}</button>
            </section>
          </aside>
        </div>
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}

      {modal === "checkin" && <Modal title="Log a LeetCode check-in" onClose={() => setModal(null)}><CheckinForm saving={saving} onSubmit={(values) => void submitAction({ action: "checkin", ...values }, "Check-in added to the feed")} /></Modal>}
      {party.isOwner && modal === "invite" && <Modal title="Invite someone to your crew" onClose={() => setModal(null)}><InviteForm saving={saving} onSubmit={(values) => void submitAction({ action: "invite", ...values }, "Invitation added to the party")} /></Modal>}
      {party.isOwner && modal === "edit" && <Modal title="Edit party pact" onClose={() => setModal(null)}><EditPartyForm party={party} saving={saving} onSubmit={(values) => void submitAction({ action: "edit", ...values }, "Party pact updated")} /></Modal>}
      {party.isOwner && modal === "members" && <Modal title="Manage party members" onClose={() => setModal(null)}><div className="manage-list">{members.map((member) => <div key={member.id}><div className="avatar" style={{ background: member.color }}>{member.initials}</div><span><strong>{member.name}</strong><small>{member.membershipStatus === "pending" ? member.status : member.handle ? `@${member.handle}` : member.status}</small></span>{member.isOwner ? <em>Owner</em> : <button type="button" disabled={saving} onClick={() => void submitAction({ action: "kick", memberId: member.id }, `${member.name} removed from the party`)}>Remove</button>}</div>)}</div></Modal>}
      {modal === "leetcode" && <Modal title={party.leetcodeHandle ? "Sync LeetCode" : "Connect LeetCode"} onClose={() => setModal(null)}><LeetCodeForm handle={party.leetcodeHandle} saving={saving} onSubmit={(values) => void syncLeetCode(values)} /></Modal>}
    </div>
  );
}

function CheckinForm({ saving, onSubmit }: { saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Problem name<input name="problem" required placeholder="e.g. Two Sum" /></label><div className="form-row"><label>Difficulty<select name="difficulty" defaultValue="Medium"><option>Easy</option><option>Medium</option><option>Hard</option></select></label><label>Result<select name="result" defaultValue="solved"><option value="solved">Solved</option><option value="attempted">Attempted</option></select></label></div><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Share check-in"}</button></form>;
}

function InviteForm({ saving, onSubmit }: { saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Name<input name="name" required placeholder="Teammate’s name" /></label><label>LeetCode handle <span className="optional-label">optional</span><input name="handle" placeholder="leetcode_username" /></label><label>Account email<input name="email" type="email" required placeholder="friend@example.com" /></label><p className="form-help">They will see this invitation after creating or logging into an account with the same email address.</p><button className="primary-button" disabled={saving}>{saving ? "Inviting…" : "Add invitation"}</button></form>;
}

function LeetCodeForm({ handle, saving, onSubmit }: { handle: string; saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>LeetCode username<input name="handle" defaultValue={handle} required placeholder="your_leetcode_username" autoComplete="off" /></label><div className="sync-note"><strong>Public profile sync</strong><p>CodeCrew imports up to 20 recent accepted submissions from your public LeetCode profile. Your password is never requested.</p></div><button className="primary-button" disabled={saving}>{saving ? "Syncing with LeetCode…" : handle ? "Sync accepted submissions" : "Connect and sync"}</button></form>;
}

function EditPartyForm({ party, saving, onSubmit }: { party: DashboardData["party"]; saving: boolean; onSubmit: (values: Record<string, string>) => void }) {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); onSubmit(Object.fromEntries(form.entries()) as Record<string, string>); };
  return <form className="form" onSubmit={submit}><label>Party name<input name="name" defaultValue={party.name} required /></label><label>Mission<textarea name="description" defaultValue={party.description} required /></label><div className="form-row"><label>Problems per week<input name="weeklyGoal" type="number" min="1" max="50" defaultValue={party.weeklyGoal} required /></label><label>Deadline<input name="deadline" type="date" defaultValue={party.deadline} required /></label></div><label>Reward<input name="reward" defaultValue={party.reward} required /></label><label>Consequence<input name="consequence" defaultValue={party.consequence} required /></label><button className="primary-button" disabled={saving}>{saving ? "Saving…" : "Save party pact"}</button></form>;
}
