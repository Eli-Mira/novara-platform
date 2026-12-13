import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import type { CopyKey } from '../lib/i18n';
import { loadDemo, saveDemo, uid } from '../lib/demoStore';
import type { DemoState } from '../lib/demoStore';
import { createTaskRepository } from '../lib/taskRepository';
import { supabase as supabaseClient } from '../lib/supabase';
import { canEditTask, canManageSprint } from '../lib/permissions';
import { pointsFor, relativeTime } from '../lib/score';
import { useScrollReveal } from '../lib/scrollReveal';
import { initials, teamMembers } from '../lib/ui';
import {
  applyAnnouncement,
  applyCheckIn,
  applyIdeaApplication,
  applyIdeaApplicationDecision,
  applyIdeaCreate,
  applyKudos,
  applyPortfolioCreate,
  applyRepoSubmission,
  applyRepoSync,
  applyRetroCreate,
  applyRoadmapCreate,
  applyRoadmapToggle,
  applyScoreAdjustment,
  applySprintCreate,
  applySprintReview,
  applySprintSubmission,
  applySupportCaseCreate,
  applySupportCaseResolve,
  applyTaskCreate,
  applyTaskUpdate,
  buildCsvReport,
  buildUserExportJson,
} from '../lib/workspaceActions';
import type { Profile, Task } from '../types';
import TaskList from '../components/TaskList';
import IdeaBoard from '../components/IdeaBoard';
import TaskDetail from '../components/TaskDetail';
import Overview, { type WorkspaceTab } from '../components/Overview';
import TeamView from '../components/TeamView';
import ProfileView from '../components/ProfileView';
import AdminView from '../components/AdminView';
import Scoreboard from '../components/Scoreboard';
import HackathonHub from '../components/HackathonHub';
import RoadmapView from '../components/RoadmapView';
import PortfolioView from '../components/PortfolioView';
import TeamRoom from '../components/TeamRoom';
import GitHubAuthorizeModal from '../components/GitHubAuthorizeModal';
import GitHubLink from '../components/GitHubLink';
import NovaraMark from '../components/NovaraMark';
import UtilityControls from '../components/UtilityControls';

type Tab = WorkspaceTab;

const navGroups: { labelKey: CopyKey; items: { id: Tab; labelKey: CopyKey; icon: string; adminOnly?: boolean }[] }[] = [
  {
    labelKey: 'navWorkspace',
    items: [
      { id: 'overview', labelKey: 'tabOverview', icon: '◈' },
      { id: 'tasks', labelKey: 'tabTasks', icon: '☰' },
      { id: 'discover', labelKey: 'tabDiscover', icon: '◎' },
      { id: 'team', labelKey: 'tabTeams', icon: '⬡' },
      { id: 'sprints', labelKey: 'tabHackathons', icon: '✦' },
    ],
  },
  {
    labelKey: 'navAccount',
    items: [
      { id: 'scoreboard', labelKey: 'tabLeaderboard', icon: '♛' },
      { id: 'profile', labelKey: 'tabProfile', icon: '◯' },
      { id: 'notifications', labelKey: 'tabAlerts', icon: '◔' },
      { id: 'admin', labelKey: 'tabAdmin', icon: '◇', adminOnly: true },
    ],
  },
];

const tabTitleKey: Partial<Record<Tab, CopyKey>> = {
  tasks: 'titleTasks',
  discover: 'titleDiscover',
  team: 'titleTeams',
  sprints: 'titleHackathons',
  scoreboard: 'titleLeaderboard',
  profile: 'titleProfile',
  notifications: 'titleAlerts',
  admin: 'titleAdmin',
};

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Dashboard() {
  const { profile, signOut, mode, updateProfile, connectGitHub, disconnectGitHub, signInWithGitHub } = useAuth();
  const { t } = usePreferences();
  const contentRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<Tab>('overview');
  const [state, setState] = useState<DemoState>(() => loadDemo());
  const [selected, setSelected] = useState<Task | null>(null);
  const [ghModalOpen, setGhModalOpen] = useState(false);
  const [ghBusy, setGhBusy] = useState(false);
  const [ghError, setGhError] = useState<string | null>(null);
  useScrollReveal(contentRef, tab);

  const [focusMinutes, setFocusMinutes] = useState(() => {
    try {
      const raw = localStorage.getItem('novara_focus_v1');
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      return map[profile?.id ?? 'guest'] ?? 0;
    } catch {
      return 0;
    }
  });

  useEffect(() => {
    const html = document.scrollingElement;
    if (html) html.scrollTop = 0;
    window.scrollTo(0, 0);
  }, [tab]);

  const members = useMemo(
    () => (profile ? teamMembers(state.users, profile) : state.users),
    [state.users, profile],
  );

  const repo = useMemo(
    () =>
      mode === 'supabase' && supabaseClient
        ? createTaskRepository({ mode: 'supabase', supabase: supabaseClient, userId: profile?.id ?? 'guest' })
        : createTaskRepository({ mode: 'demo' }),
    [mode, profile?.id],
  );

  useEffect(() => {
    if (mode !== 'supabase') return;
    let alive = true;
    repo
      .listTasks()
      .then((tasks) => {
        if (alive) setState((current) => ({ ...current, tasks }));
      })
      .catch((error) => console.error('Task load failed', error));
    return () => {
      alive = false;
    };
  }, [mode, repo]);

  if (!profile) return null;

  const actor = profile;
  const unread = state.notifications.filter((item) => item.userId === actor.id && !item.read).length;
  const visibleGroups = navGroups.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.adminOnly || actor.role === 'admin'),
  }));

  function commit(next: DemoState | null) {
    if (!next) return;
    saveDemo(next);
    setState(next);
  }

  function commitTasks(next: DemoState | null) {
    if (!next) return;
    repo.saveTasks(next).then(setState).catch((error) => console.error('Task save failed', error));
  }

  function commitProfile(updated: Profile) {
    commit({
      ...state,
      users: state.users.map((user) => (user.id === updated.id ? updated : user)),
      currentUser: updated,
    });
  }

  function updateTask(id: string, patch: Partial<Task>) {
    const res = applyTaskUpdate(state, actor, members, id, patch);
    if (!res) return;
    commitTasks(res.next);
    if (selected?.id === id) setSelected(res.updated);
  }

  function deleteTask(id: string) {
    const target = state.tasks.find((task) => task.id === id);
    if (!target || !canEditTask(actor, target).allowed) return;
    const next = { ...state, tasks: state.tasks.filter((task) => task.id !== id) };
    repo.deleteTask(id, next).then(setState).catch((error) => console.error('Task delete failed', error));
    if (selected?.id === id) setSelected(null);
  }

  function addComment(body: string) {
    if (!selected) return;
    updateTask(selected.id, {
      comments: [
        ...selected.comments,
        { id: uid('c'), taskId: selected.id, authorId: actor.id, authorName: actor.fullName, body, createdAt: new Date().toISOString() },
      ],
    });
  }

  async function saveProfile(patch: Partial<Profile>) {
    const safePatch: Partial<Profile> = {
      ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
      ...(patch.headline !== undefined ? { headline: patch.headline } : {}),
      ...(patch.major !== undefined ? { major: patch.major } : {}),
      ...(patch.skills !== undefined ? { skills: patch.skills } : {}),
      ...(patch.goals !== undefined ? { goals: patch.goals } : {}),
    };
    await updateProfile(safePatch);
    commitProfile({ ...actor, ...safePatch });
  }

  async function handleConnectGitHub(handle: string, repos: string[]) {
    const res = await connectGitHub(handle, repos);
    if (!res.error) {
      commitProfile({
        ...actor,
        githubHandle: handle.trim().replace(/^@/, ''),
        githubConnectedAt: new Date().toISOString(),
        githubRepos: repos,
      });
    }
    return res;
  }

  async function handleDisconnectGitHub() {
    const res = await disconnectGitHub();
    if (!res.error) {
      commitProfile({ ...actor, githubHandle: undefined, githubConnectedAt: undefined, githubRepos: [] });
    }
    return res;
  }

  function addFocus(minutes: number) {
    const next = focusMinutes + minutes;
    setFocusMinutes(next);
    try {
      const raw = localStorage.getItem('novara_focus_v1');
      const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
      localStorage.setItem('novara_focus_v1', JSON.stringify({ ...map, [actor.id]: next }));
    } catch {
      // local persistence is best-effort in demo mode
    }
  }

  async function handleModalGitHubAuthorize(input: { handle: string; fullName: string }) {
    setGhBusy(true);
    setGhError(null);
    const res = mode === 'supabase' ? await signInWithGitHub() : await handleConnectGitHub(input.handle, actor.githubRepos ?? []);
    setGhBusy(false);
    if (res.error) {
      setGhError(res.error);
      return;
    }
    setGhModalOpen(false);
  }

  const notifications = state.notifications.filter((item) => item.userId === actor.id);
  const myRoadmap = state.roadmaps.find((roadmap) => roadmap.ownerId === actor.id);
  const myPortfolio = state.portfolio.filter((item) => item.ownerId === actor.id);
  const myMentorship = state.mentorship.filter((note) => note.mentorId === actor.id || note.menteeId === actor.id);
  const activeTitleKey = tabTitleKey[tab];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="side-brand">
          <div className="brand-mark">
            <NovaraMark size={32} />
            <span>{t('brandName')}</span>
          </div>
          <span className="tiny side-sub">{t('studentOs')}</span>
        </div>

        <nav aria-label="Primary">
          {visibleGroups.map((group) => (
            <div className="nav-group" key={group.labelKey}>
              <span className="nav-label">{t(group.labelKey)}</span>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={'nav-item' + (tab === item.id ? ' active' : '')}
                  aria-current={tab === item.id ? 'page' : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                  <span className="nav-text"><span className="nav-long">{t(item.labelKey)}</span><span className="nav-short">{t(item.labelKey)}</span></span>
                  {item.id === 'notifications' && unread > 0 && <span className="nav-badge">{unread}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="side-user">
            <span className="avatar">{initials(actor.fullName)}</span>
            <div>
              <strong>{actor.fullName}</strong>
              <span className="tiny">{pointsFor(state.audit, actor.id)} {t('points')} · {actor.role}</span>
            </div>
          </div>
          <GitHubLink className="icon-btn light github-link" />
          <button className="icon-btn light" type="button" aria-label={t('signOut')} title={t('signOut')} onClick={() => void signOut()}>⇥</button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-title">
            <span className="tiny muted">{actor.team ?? t('brandName')}</span>
            <strong>{activeTitleKey ? t(activeTitleKey) : t('navWorkspace')}</strong>
          </div>
          <div className="topbar-actions">
            <button
              className="btn ghost small topbar-gh-btn"
              type="button"
              onClick={() => {
                if (actor.githubHandle) setTab('profile');
                else {
                  setGhError(null);
                  setGhModalOpen(true);
                }
              }}
              title={actor.githubHandle ? '@' + actor.githubHandle : t('connectGitHub')}
            >
              {actor.githubHandle ? '@' + actor.githubHandle : t('connectGitHub')}
            </button>
            <UtilityControls compact />
            <button className="icon-btn" type="button" aria-label={unread + ' ' + t('tabAlerts')} onClick={() => setTab('notifications')}>
              ◔{unread > 0 && <span className="dot" />}
            </button>
            <button className="topbar-user" type="button" onClick={() => setTab('profile')}>
              <span className="avatar xs">{initials(actor.fullName)}</span>
              <span className="tiny">{actor.fullName.split(' ')[0]}</span>
            </button>
          </div>
        </header>

        <main className="app-content" ref={contentRef}>
          {tab === 'overview' && (
            <Overview
              profile={actor}
              tasks={state.tasks}
              ideas={state.ideas}
              audit={state.audit}
              members={members}
              focusMinutes={focusMinutes}
              onFocus={addFocus}
              onOpenTask={setSelected}
              onGo={setTab}
            />
          )}

          {tab === 'tasks' && (
            <div className="tasks-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{t('eyebrowTasks')}</span>
                  <h1 className="serif">{t('titleTasks')}</h1>
                  <p className="lede">{t('subTasks')}</p>
                </div>
                <span className="tiny muted">{mode === 'demo' ? t('demoWorkspaceTag') : t('liveWorkspaceTag')}</span>
              </header>
              <TaskList
                tasks={state.tasks}
                members={members}
                profile={actor}
                onCreate={(draft) => commitTasks(applyTaskCreate(state, actor, members, draft))}
                onOpen={setSelected}
                onStatus={(task, status) => updateTask(task.id, { status })}
                onDelete={deleteTask}
              />
            </div>
          )}

          {tab === 'discover' && (
            <div className="discover-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{t('eyebrowDiscover')}</span>
                  <h1 className="serif">{t('titleDiscover')}</h1>
                  <p className="lede">{t('subDiscover')}</p>
                </div>
              </header>
              <IdeaBoard
                ideas={state.ideas}
                profile={actor}
                onVote={(id) =>
                  commit({
                    ...state,
                    ideas: state.ideas.map((idea) => {
                      if (idea.id !== id) return idea;
                      const votedBy = idea.votedBy.includes(actor.id)
                        ? idea.votedBy.filter((userId) => userId !== actor.id)
                        : [...idea.votedBy, actor.id];
                      return { ...idea, votedBy, votes: votedBy.length };
                    }),
                  })
                }
                onCreate={(draft) => commit(applyIdeaCreate(state, actor, draft))}
                onStatus={(id, status) => {
                  const target = state.ideas.find((idea) => idea.id === id);
                  if (!target || (actor.role === 'member' && target.authorId !== actor.id)) return;
                  commit({ ...state, ideas: state.ideas.map((idea) => (idea.id === id ? { ...idea, status } : idea)) });
                }}
                onApply={(ideaId, draft) => commit(applyIdeaApplication(state, actor, ideaId, draft))}
                onDecideApplication={(ideaId, appId, status) => commit(applyIdeaApplicationDecision(state, actor, ideaId, appId, status))}
              />
            </div>
          )}

          {tab === 'team' && (
            <div className="team-view">
              <TeamView profile={actor} members={members} tasks={state.tasks} audit={state.audit} onKudos={(m) => commit(applyKudos(state, actor, m))} onGoTasks={() => setTab('tasks')} />
              <TeamRoom
                profile={actor}
                retros={state.retros}
                announcements={state.announcements}
                sprints={state.sprints}
                onCreateRetro={(draft) => commit(applyRetroCreate(state, actor, draft))}
                onToggleAction={(retroId, actionId) =>
                  commit({
                    ...state,
                    retros: state.retros.map((retro) =>
                      retro.id === retroId
                        ? { ...retro, actions: retro.actions.map((action) => (action.id === actionId ? { ...action, done: !action.done } : action)) }
                        : retro,
                    ),
                  })
                }
                onAnnounce={(draft) => commit(applyAnnouncement(state, actor, members, draft))}
              />
            </div>
          )}

          {tab === 'sprints' && (
            <div className="sprints-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{t('eyebrowHackathons')}</span>
                  <h1 className="serif">{t('titleHackathons')}</h1>
                  <p className="lede">{t('subHackathons')}</p>
                </div>
                <span className="tiny muted">{t('rubricBadge')}</span>
              </header>
              <HackathonHub
                profile={actor}
                members={members}
                sprints={state.sprints}
                onToggleRunMode={(sprint) => {
                  if (!canManageSprint(actor).allowed) return;
                  commit({ ...state, sprints: state.sprints.map((item) => (item.id === sprint.id ? { ...item, runMode: !item.runMode } : item)) });
                }}
                onSetSprintStatus={(sprint, status) => {
                  if (!canManageSprint(actor).allowed) return;
                  commit({ ...state, sprints: state.sprints.map((item) => (item.id === sprint.id ? { ...item, status } : item)) });
                }}
                onToggleChecklist={(sprintId, itemId) =>
                  commit({
                    ...state,
                    sprints: state.sprints.map((item) =>
                      item.id === sprintId
                        ? { ...item, checklist: (item.checklist ?? []).map((chk) => (chk.id === itemId ? { ...chk, done: !chk.done } : chk)) }
                        : item,
                    ),
                  })
                }
                onCreateSprint={(draft) => commit(applySprintCreate(state, actor, draft))}
                onSubmit={(draft) => commit(applySprintSubmission(state, actor, members, draft))}
                onPublishReview={(sub, sprint) => commit(applySprintReview(state, actor, members, sub, sprint))}
              />
            </div>
          )}

          {tab === 'scoreboard' && (
            <div className="scoreboard-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{t('eyebrowLeaderboard')}</span>
                  <h1 className="serif">{t('titleLeaderboard')}</h1>
                  <p className="lede">{t('subLeaderboard')}</p>
                </div>
              </header>
              <Scoreboard profile={actor} members={members} tasks={state.tasks} sprints={state.sprints} audit={state.audit} onOpenAppeal={() => setTab('profile')} />
            </div>
          )}

          {tab === 'profile' && (
            <div className="profile-page">
              <ProfileView
                profile={actor}
                tasks={state.tasks}
                audit={state.audit}
                supportCases={state.supportCases}
                repoSubmissions={state.repoSubmissions}
                onSave={saveProfile}
                onConnectGitHub={handleConnectGitHub}
                onDisconnectGitHub={handleDisconnectGitHub}
                onSubmitRepo={(inspection, verdict) => commit(applyRepoSubmission(state, actor, inspection, verdict))}
                onSyncRepos={(liveRepos) => commit(applyRepoSync(state, actor, liveRepos))}
                onExportData={() =>
                  downloadFile('novara-' + (actor.githubHandle || actor.id) + '-export.json', buildUserExportJson(state, actor), 'application/json;charset=utf-8')
                }
                onCreateSupportCase={(draft) => commit(applySupportCaseCreate(state, actor, members, draft))}
              />
              <div className="growth-grid">
                <RoadmapView roadmap={myRoadmap} skills={actor.skills ?? []} onCreate={(track, goal) => commit(applyRoadmapCreate(state, actor, track, goal))} onToggle={(stepId) => commit(applyRoadmapToggle(state, actor, stepId))} />
                <PortfolioView profile={actor} items={myPortfolio} tasks={state.tasks} sprints={state.sprints} onCreate={(draft) => commit(applyPortfolioCreate(state, actor, draft))} />
              </div>
              {myMentorship.length > 0 && (
                <section className="panel mentorship-panel">
                  <div className="row between">
                    <div>
                      <span className="tiny gold">MENTORSHIP</span>
                      <h2 className="serif">A second perspective</h2>
                    </div>
                    <span className="pill">{myMentorship[0].status}</span>
                  </div>
                  {myMentorship.map((note) => {
                    const other = members.find((member) => member.id === (note.mentorId === actor.id ? note.menteeId : note.mentorId));
                    return (
                      <div className="mentorship-note" key={note.id}>
                        <span className="avatar">{initials(other?.fullName ?? 'Mentor')}</span>
                        <div>
                          <strong>{note.mentorId === actor.id ? 'Mentoring ' : 'Mentored by '}{other?.fullName ?? 'a teammate'}</strong>
                          <p className="small muted">{note.body}</p>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
            </div>
          )}

          {tab === 'notifications' && (
            <div className="notifications-view">
              <header className="page-head">
                <div>
                  <span className="tiny gold">{t('eyebrowAlerts')}</span>
                  <h1 className="serif">{t('titleAlerts')}</h1>
                  <p className="lede">{t('subAlerts')}</p>
                </div>
                <button
                  className="btn ghost"
                  type="button"
                  onClick={() => commit({ ...state, notifications: state.notifications.map((item) => (item.userId === actor.id ? { ...item, read: true } : item)) })}
                  disabled={unread === 0}
                >
                  {t('markAllRead')}
                </button>
              </header>
              <section className="panel">
                {notifications.length === 0 ? (
                  <div className="empty-state"><span className="empty-icon">◔</span><strong>{t('noNotifications')}</strong><p>{t('noNotificationsSub')}</p></div>
                ) : (
                  <div className="notification-list">
                    {notifications.map((item) => (
                      <div className={'notification' + (item.read ? '' : ' unread')} key={item.id}>
                        <span className={'notif-icon ' + item.kind} aria-hidden="true">{item.kind === 'score' ? '♛' : item.kind === 'review' ? '◌' : item.kind === 'support' ? '✧' : '◈'}</span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <span className="tiny muted">{relativeTime(item.createdAt)}</span>
                        </div>
                        {!item.read && <span className="unread-dot" />}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === 'admin' && actor.role === 'admin' && (
            <AdminView
              profile={actor}
              members={members}
              tasks={state.tasks}
              audit={state.audit}
              supportCases={state.supportCases}
              onCheckIn={(m, note) => commit(applyCheckIn(state, actor, m, note))}
              onResolveCase={(id, status, resolution) => commit(applySupportCaseResolve(state, actor, id, status, resolution))}
              onAdjust={(m, delta, reason) => commit(applyScoreAdjustment(state, actor, m, delta, reason))}
              onExport={() => downloadFile('novara-progress-report.csv', buildCsvReport(state, members), 'text/csv;charset=utf-8')}
            />
          )}
        </main>
      </div>

      {selected && (
        <TaskDetail
          task={state.tasks.find((task) => task.id === selected.id) ?? selected}
          profile={actor}
          onClose={() => setSelected(null)}
          onPatch={(patch) => updateTask(selected.id, patch)}
          onComment={addComment}
        />
      )}

      <GitHubAuthorizeModal
        open={ghModalOpen}
        mode={mode}
        busy={ghBusy}
        error={ghError}
        initialHandle={actor.githubHandle ?? ''}
        onClose={() => setGhModalOpen(false)}
        onAuthorize={handleModalGitHubAuthorize}
      />
    </div>
  );
}
