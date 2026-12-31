// What stands beside the people sim's devices (dev/people):
//   mail <folder>                 a mail server taking all it is given (SMTP on 2525), each letter a file in <folder>:
//                                 the server's passcodes come by it
//   forward <port> <host>         this computer's localhost:<port> is <host>'s: a passkey is made at localhost or over
//                                 HTTPS only, and the sim has no certificates a browser takes
import { mkdirSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { join } from 'node:path';

const [what, a, b] = process.argv.slice(2);
if (what === 'mail') {
  mkdirSync(a!, { recursive: true });
  let n = 0;
  createServer((s) => {
    let rest = '';
    let letter: string[] | null = null;
    let to = '';
    s.write('220 sim ESMTP\r\n');
    s.on('error', () => undefined);
    s.on('data', (d: Buffer) => {
      const lines = (rest + d.toString()).split('\r\n');
      rest = lines.pop()!;
      for (const l of lines) {
        if (letter) {
          if (l !== '.') {
            letter.push(l);
            continue;
          }
          writeFileSync(join(a!, `${String(++n).padStart(4, '0')}-${to}.eml`), letter.join('\n'));
          letter = null;
          s.write('250 kept\r\n');
        } else if (/^(EHLO|HELO)/i.test(l)) s.write('250 sim\r\n');
        else if (/^RCPT/i.test(l)) {
          to = /<([^>]+)>/.exec(l)?.[1] ?? 'someone';
          s.write('250 ok\r\n');
        } else if (/^DATA/i.test(l)) {
          letter = [];
          s.write('354 go on\r\n');
        } else if (/^QUIT/i.test(l)) s.end('221 bye\r\n');
        else s.write('250 ok\r\n');
      }
    });
  }).listen(2525, '127.0.0.1', () => console.log('mail ready'));
} else if (what === 'forward') {
  createServer((s) => {
    const to = connect(Number(a), b!);
    s.pipe(to).pipe(s);
    for (const x of [s, to]) x.on('error', () => (s.destroy(), to.destroy()));
  }).listen(Number(a), 'localhost', () => console.log('forward ready'));
} else throw new Error('mail <folder>, or forward <port> <host>');
