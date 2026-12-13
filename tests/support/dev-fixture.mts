import { app } from 'electron'
import { isolateProfile, loadMorty } from './electron.mts'
import { scenarios, seedFixtures } from './fixtures.mts'

const scenario = scenarios.find((name) => process.argv.includes(name))
if (!scenario) throw new Error('Expected a named fixture scenario')
const profile = isolateProfile()
try {
  await seedFixtures(profile.home, scenario)
  console.log('Morty fixture', scenario)
  app.on('window-all-closed', () => app.quit())
  await loadMorty()
} catch (error) {
  profile.cleanup()
  throw error
}
