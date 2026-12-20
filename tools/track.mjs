// Compute a score at build time so playback can change tracks without I/O.
import {writeFileSync} from 'node:fs'
import {readProject} from './project.mjs'
import {scorePattern} from '../core/score.mjs'
const [name,dest,argument]=process.argv.slice(2)
try {
  const pattern=scorePattern(readProject(name),Number(argument??0))
  if (dest==='-') process.stdout.write(pattern)
  else writeFileSync(dest,pattern)
} catch (error) {
  console.error(error.message)
  process.exitCode=1
}
