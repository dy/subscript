import test from 'tst'

const RUNS = 3e4
const src = c => `1 + (a * b / c % d) - 2.0 + -3e-3 * +4.4e4 / f.g[0] - i.j(+k == 1)(${c})`
const jsepUrl = 'https://cdn.jsdelivr.net/npm/jsep@1.4.0/dist/jsep.js'

// CPU time, in rounds that alternate between the two parsers: on a busy machine the clock
// counts the time spent waiting for a core. The timeout spans that wait and jsep's download.
const race = async ({ ok }, {RUNS, src, name, url, jsepUrl}) => {
  const { parse } = await import(url)
  const jsep = (await import(jsepUrl)).default

  const cpu = ({ user, system } = process.cpuUsage()) => (user + system) / 1e3
  const round = (fn, from = cpu()) => {
    for (let i = 0; i < RUNS; i++) fn(src(i))
    return cpu() - from
  }
  round(parse), round(jsep) // warm up

  let time = Infinity, baseline = Infinity
  for (let r = 0; r < 5; r++) time = Math.min(time, round(parse)), baseline = Math.min(baseline, round(jsep))
  console.log(`${name}: ${time.toFixed(1)}ms, jsep: ${baseline.toFixed(1)}ms`)
  ok(time <= baseline, `${name} (${time.toFixed(0)}ms) should be <= jsep (${baseline.toFixed(0)}ms)`)
}

for (const [name, file] of [['expr', 'subscript'], ['justin', 'justin']])
  test.fork(`perf: ${name} <= jsep`, {timeout: 30000, data: {RUNS, src, name, url: new URL(`../${file}.js`, import.meta.url).href, jsepUrl}}, race)
