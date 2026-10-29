import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import nodemailer from 'nodemailer';

const message = {
  from: '"SIMGHEF test" <sender@example.invalid>',
  to: { name: 'Destinataire épreuve', address: 'recipient@example.invalid' },
  replyTo: 'reply@example.invalid',
  subject: 'Épreuve de compatibilité',
  text: 'Message synthétique uniquement.',
  attachments: [{ filename: 'preuve.txt', content: Buffer.from('synthetic attachment') }],
};

test('updated Nodemailer composes the structured recipient and Buffer attachments used by the queue', async () => {
  const transport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'windows' });
  const result = await transport.sendMail(message);
  assert.deepEqual(result.envelope.to, ['recipient@example.invalid']);
  const mime = result.message.toString();
  assert.match(mime, /Reply-To: reply@example.invalid/);
  assert.match(mime, /filename=preuve.txt|filename="preuve.txt"/);
  assert.match(mime, /multipart\/mixed/);
  assert.match(mime, /c3ludGhldGljIGF0dGFjaG1lbnQ=/);
});

test('updated Nodemailer authenticates and sends a synthetic message to a loopback SMTP fixture', { timeout: 10000 }, async () => {
  const commands = [];
  const sockets = new Set();
  let delivered = '';
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.setEncoding('utf8');
    socket.write('220 localhost synthetic SMTP\r\n');
    let buffer = '';
    let data = false;
    socket.on('data', chunk => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (data) {
          if (line === '.') { data = false; socket.write('250 accepted synthetic message\r\n'); }
          else delivered += line + '\n';
          continue;
        }
        const command = line.split(' ')[0].toUpperCase();
        commands.push(command); // No AUTH payload is retained.
        if (command === 'EHLO') socket.write('250-localhost\r\n250-AUTH PLAIN\r\n250 SIZE 1048576\r\n');
        else if (command === 'AUTH') socket.write('235 authenticated fixture\r\n');
        else if (command === 'DATA') { data = true; socket.write('354 continue\r\n'); }
        else if (command === 'QUIT') socket.end('221 bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const transport = nodemailer.createTransport({
    host: '127.0.0.1', port: server.address().port, secure: false, ignoreTLS: true,
    auth: { user: 'synthetic-user', pass: 'synthetic-only' },
    connectionTimeout: 3000, socketTimeout: 3000,
  });
  try {
    const result = await transport.sendMail(message);
    assert.deepEqual(result.accepted, ['recipient@example.invalid']);
    assert.deepEqual(result.rejected, []);
    assert.ok(commands.includes('AUTH'));
    assert.ok(commands.includes('DATA'));
    assert.match(delivered, /Reply-To: reply@example.invalid/);
    assert.match(delivered, /multipart\/mixed/);
  } finally {
    transport.close();
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => server.close(resolve));
  }
});
