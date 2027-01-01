import fs from 'node:fs/promises';
const cfg = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN set, skipping fetch.'); process.exit(0); }

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data;
}
const login = cfg.username;
const { user } = await gql(`query($login:String!){ user(login:$login){
  createdAt avatarUrl(size:460) followers{totalCount} pullRequests{totalCount} issues{totalCount} repositoriesContributedTo(contributionTypes:[COMMIT,ISSUE,PULL_REQUEST,REPOSITORY]){totalCount}
  contributionsCollection{ contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount } } } } } }`, { login });

let commits = 0;
for (let y = new Date(user.createdAt).getUTCFullYear(); y <= new Date().getUTCFullYear(); y++) {
  const d = await gql(`query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
    contributionsCollection(from:$from,to:$to){ totalCommitContributions } } }`,
    { login, from: `${y}-01-01T00:00:00Z`, to: `${y}-12-31T23:59:59Z` });
  commits += d.user.contributionsCollection.totalCommitContributions;
}

let after = null, repos = 0, stars = 0;
const langs = {};
do {
  const d = await gql(`query($login:String!,$after:String){ user(login:$login){
    repositories(first:100,after:$after,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC){
      totalCount pageInfo{hasNextPage endCursor}
      nodes{ stargazerCount languages(first:30){ edges{ size node{ name color } } } } } } }`, { login, after });
  const r = d.user.repositories;
  repos = r.totalCount;
  for (const n of r.nodes) {
    stars += n.stargazerCount;
    for (const { size, node } of n.languages.edges) {
      (langs[node.name] ??= { name: node.name, color: node.color, size: 0 }).size += size;
    }
  }
  after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (after);

const cal = user.contributionsCollection.contributionCalendar;
// commits per day, for the spline charts
const { user: u } = await gql(`query($login:String!){ user(login:$login){ contributionsCollection{
  commitContributionsByRepository(maxRepositories:100){ contributions(first:100){ nodes{ occurredAt commitCount } } } } } }`, { login });
const perDay = {};
for (const r of u.contributionsCollection.commitContributionsByRepository)
  for (const n of r.contributions.nodes) perDay[n.occurredAt.slice(0, 10)] = (perDay[n.occurredAt.slice(0, 10)] ?? 0) + n.commitCount;

const data = {
  contributedTo: user.repositoriesContributedTo.totalCount,
  commits, prs: user.pullRequests.totalCount, issues: user.issues.totalCount, stars, repos,
  followers: user.followers.totalCount, total: cal.totalContributions,
  days: cal.weeks.flatMap(w => w.contributionDays.map(x => ({ date: x.date, count: x.contributionCount, commits: perDay[x.date] ?? 0 }))),
  languages: Object.values(langs).sort((a, b) => b.size - a.size),
};
await fs.mkdir('profile/data', { recursive: true });
await fs.writeFile('profile/data/github.json', JSON.stringify(data));
const img = await fetch(user.avatarUrl);
if (img.ok) await fs.writeFile('profile/data/avatar.png', Buffer.from(await img.arrayBuffer()));
console.log('Saved profile/data/github.json');
