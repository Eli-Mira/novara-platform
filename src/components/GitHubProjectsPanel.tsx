import { useCallback, useEffect, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { fetchRepoInspection, fetchUserRepos, type RepoInspection } from '../lib/githubApi';
import { checkJudgeQuota, JUDGE_HOURLY_LIMIT, judgeRepository } from '../lib/repoJudge';
import { relativeTime } from '../lib/score';
import type { GitHubRepo, Profile, RepoJudgeVerdict, RepoSubmission } from '../types';

export default function GitHubProjectsPanel({
  profile,
  submissions,
  onSubmitRepo,
  onSyncRepos,
}: {
  profile: Profile;
  submissions: RepoSubmission[];
  onSubmitRepo: (inspection: RepoInspection, verdict: RepoJudgeVerdict) => void;
  onSyncRepos: (repos: GitHubRepo[]) => void;
}) {
  const { t } = usePreferences();
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [judgingRepo, setJudgingRepo] = useState<string | null>(null);
  const [judgeMessage, setJudgeMessage] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [quota, setQuota] = useState(() => checkJudgeQuota(profile.id));

  const mySubmissions = submissions.filter((s) => s.ownerId === profile.id);
  const submissionMap = new Map(mySubmissions.map((s) => [s.repoFullName.toLowerCase(), s]));

  const syncFromGitHub = useCallback(
    async (force = false) => {
      if (!profile.githubHandle) return;
      setLoading(true);
      setError(null);
      const res = await fetchUserRepos(profile.githubHandle, { force });
      setLoading(false);
      if (res.error && res.repos.length === 0) {
        setError(res.error);
        return;
      }
      if (res.error) setError(res.error);
      setRepos(res.repos);
      setLastSyncedAt(new Date().toISOString());
      if (res.repos.length > 0) onSyncRepos(res.repos);
    },
    [profile.githubHandle, onSyncRepos],
  );

  // Auto-sync when GitHub handle connects and when tab regains focus
  useEffect(() => {
    if (!profile.githubHandle) {
      setRepos([]);
      return;
    }
    void syncFromGitHub(false);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromGitHub(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [profile.githubHandle, syncFromGitHub]);

  async function handleJudge(repo: GitHubRepo) {
    setJudgingRepo(repo.fullName);
    setJudgeMessage(null);
    setError(null);
    const inspected = await fetchRepoInspection(repo.fullName);
    if (!inspected.data) {
      setJudgingRepo(null);
      setError(inspected.error ?? 'Could not inspect repository.');
      return;
    }
    const judged = await judgeRepository(inspected.data, profile.id);
    setQuota(checkJudgeQuota(profile.id));
    setJudgingRepo(null);
    if (!judged.verdict) {
      setError(judged.error ?? 'Could not evaluate repository.');
      return;
    }
    onSubmitRepo(inspected.data, judged.verdict);
    setJudgeMessage(
      `${repo.name}: ${judged.verdict.total}/100 (+${judged.verdict.pointsAwarded} pts · ${judged.verdict.engine === 'freellmapi' ? 'FreeLLMAPI' : 'Automated Rubric'})`,
    );
  }

  return (
    <section className="panel gh-projects-panel" data-reveal>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="row" style={{ gap: 8 }}>
            <h2 className="serif">{t('ghProjectsTitle')}</h2>
            {profile.githubHandle && <span className="pill gold-pill gh-handle-link">@{profile.githubHandle}</span>}
          </div>
          <p className="small muted">{t('ghProjectsSub')}</p>
        </div>
        {profile.githubHandle && (
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="pill" title="Fair per-account quota so classmates on shared Wi-Fi never block each other">
              {quota.hourlyRemaining}/{JUDGE_HOURLY_LIMIT} {t('ghQuotaLabel')}
            </span>
            <button
              className="btn ghost small"
              type="button"
              disabled={loading}
              onClick={() => void syncFromGitHub(true)}
            >
              {loading ? t('ghSyncing') : '↻ ' + t('ghSyncNow')}
            </button>
          </div>
        )}
      </div>

      {lastSyncedAt && profile.githubHandle && (
        <p className="tiny muted" style={{ marginTop: 8 }}>
          Synced {relativeTime(lastSyncedAt)} · Auto-sync active on focus &amp; push
        </p>
      )}

      {error && <div className="alert" role="alert" style={{ marginTop: 12 }}>{error}</div>}
      {judgeMessage && <div className="alert ok" role="status" style={{ marginTop: 12 }}>{judgeMessage}</div>}

      {!profile.githubHandle ? (
        <div className="empty-state" style={{ marginTop: 14 }}>
          <p className="small muted">{t('ghConnectPrompt')}</p>
        </div>
      ) : loading && repos.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 14 }}>
          <div className="spinner" />
          <p className="small muted">{t('ghSyncing')}</p>
        </div>
      ) : repos.length === 0 ? (
        <div className="empty-state" style={{ marginTop: 14 }}>
          <p className="small muted">{t('ghNoRepos')}</p>
        </div>
      ) : (
        <div className="repo-showcase-grid">
          {repos.map((repo) => {
            const sub = submissionMap.get(repo.fullName.toLowerCase());
            const isJudging = judgingRepo === repo.fullName;
            const hasNewPush = Boolean(
              sub && (sub.hasPendingUpdate || new Date(repo.pushedAt).getTime() > new Date(sub.verdict.judgedAt).getTime() + 60_000),
            );
            return (
              <article className={'repo-showcase-card' + (sub ? ' verified' : '')} key={repo.id}>
                <div className="repo-bands" aria-hidden="true">
                  <i /><i /><i /><i />
                </div>
                <div className="repo-card-inner">
                  <div className="row between" style={{ gap: 8 }}>
                    <a
                      className="repo-title-link"
                      href={repo.htmlUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <strong>{repo.name}</strong>
                      <span aria-hidden="true"> ↗</span>
                    </a>
                    <span className="pill">{repo.language}</span>
                  </div>

                  <p className="small muted repo-desc">
                    {repo.description || 'Public GitHub repository connected to your student profile.'}
                  </p>

                  <div className="tag-row">
                    <span className="tag">★ {repo.stars}</span>
                    <span className="tag">⑂ {repo.forks}</span>
                    <span className="tag">↻ {relativeTime(repo.pushedAt)}</span>
                    {repo.isFork && <span className="tag">Fork</span>}
                    {repo.homepage && (
                      <a className="tag link" href={repo.homepage} target="_blank" rel="noreferrer noopener">
                        {t('ghLiveDemo')} ↗
                      </a>
                    )}
                  </div>

                  {sub && (
                    <div className="repo-verdict-box">
                      <div className="row between">
                        <span className="pill gold-pill">
                          {sub.verdict.total}/100 · +{sub.verdict.pointsAwarded} {t('pts')}
                        </span>
                        <span className="tiny muted">
                          {sub.verdict.engine === 'freellmapi' ? 'FreeLLMAPI' : t('ghSubmitted')}
                          {sub.latestCommitSha ? ' · #' + sub.latestCommitSha.slice(0, 7) : ''}
                        </span>
                      </div>
                      <div className="tt-bars" aria-label="5-dimension score profile">
                        {sub.verdict.lines.map((line) => (
                          <div className="tt-bar-item" key={line.id} title={`${line.label}: ${line.score}/100`}>
                            <span className="tiny muted">{line.label.split(' ')[0]}</span>
                            <div className="tt-bar-track">
                              <b style={{ width: line.score + '%' }} />
                            </div>
                            <span className="tiny">{line.score}</span>
                          </div>
                        ))}
                      </div>
                      {hasNewPush && <span className="pill repo-sync-pill">↻ {t('ghUpdatedBadge')}</span>}
                    </div>
                  )}

                  <div className="repo-card-foot">
                    <button
                      type="button"
                      className={'btn small ' + (sub && !hasNewPush ? 'ghost' : 'gold')}
                      disabled={isJudging || (!quota.allowed && !sub)}
                      onClick={() => void handleJudge(repo)}
                    >
                      {isJudging
                        ? t('ghJudging')
                        : hasNewPush
                          ? t('ghReJudge')
                          : sub
                            ? '↻ ' + t('ghReJudge')
                            : t('ghSubmitJudge')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
