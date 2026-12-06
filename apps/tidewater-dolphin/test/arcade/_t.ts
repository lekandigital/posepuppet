// The arcade tests' one helper: ok() prints a line per check, done() ends the file with the right
// exit code. Every file under test/arcade/<area>/ is a standalone script:
//   npx tsx test/arcade/<area>/<file>.ts        one file
//   npx tsx test/arcade.ts [<area> ...]          every file (or the named areas), with a total
let failed = 0;
let passed = 0;

export function ok(name: string, cond: boolean, detail: unknown = null): void {
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`);
  if (cond) passed++; else failed++;
}

export function done(): never {
  console.log(failed ? `\n${failed} failed, ${passed} passed` : `\nall passed (${passed})`);
  process.exit(failed ? 1 : 0);
}
