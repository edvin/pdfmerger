export interface Issue {
  name: string;
  reason: string;
}

/** Files that couldn't be added. Stays until dismissed, unlike the save toast. */
export function IssueList({ issues, onDismiss }: { issues: Issue[]; onDismiss: () => void }) {
  return (
    <div className="issues" role="alert">
      <div className="issues-head">
        <span className="issues-icon" aria-hidden>
          !
        </span>
        <strong>
          {issues.length === 1 ? "1 file couldn’t be added" : `${issues.length} files couldn’t be added`}
        </strong>
        <button className="icon-btn" title="Dismiss" onClick={onDismiss}>
          ×
        </button>
      </div>
      <ul>
        {issues.map((i, n) => (
          <li key={n}>
            <span className="issue-name">{i.name}</span> <span className="muted">{i.reason}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
