// Runs before `npm run deploy:dev` and `npm run deploy:production` (npm's pre
// scripts). A deploy builds the working tree as it stands, so it must be
// exactly the reviewed commit: HEAD equal to origin/<branch>, nothing
// uncommitted. Otherwise the footer's sha names a commit that isn't what's
// live, or production gets work Harry hasn't seen on the dev site.
//
//   node tools/deploy-gate.mjs dev    # before deploy:dev
//   node tools/deploy-gate.mjs main   # before deploy:production
import { execFileSync } from 'node:child_process'

const branch = process.argv[2]
if (branch !== 'dev' && branch !== 'main') {
  console.error('deploy gate: say which branch, dev or main')
  process.exit(2)
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()

try {
  git('fetch', '--quiet', 'origin', `refs/heads/${branch}:refs/remotes/origin/${branch}`)
} catch {
  console.error(`deploy gate: refusing to deploy: could not fetch origin/${branch} (does it exist yet?)`)
  process.exit(1)
}
const head = git('rev-parse', 'HEAD')
const remote = git('rev-parse', `origin/${branch}`)
const dirty = git('status', '--porcelain')
const problems = []
if (head !== remote) problems.push(`HEAD ${head.slice(0, 7)} is not origin/${branch} ${remote.slice(0, 7)}: check out origin/${branch} first`)
if (dirty) problems.push(`the tree has uncommitted changes:\n${dirty}`)
if (problems.length) {
  console.error(`deploy gate: refusing to deploy ${branch === 'main' ? 'production' : 'dev'}.\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log(`deploy gate: deploying origin/${branch} at ${head.slice(0, 7)}, clean tree`)
