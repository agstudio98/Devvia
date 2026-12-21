const nodemailer = require('nodemailer');

const sendVerificationCode = async (to, code) => {
  const { SMTP_USER, SMTP_APP_PASSWORD, MAIL_FROM } = process.env;
  if (!SMTP_USER || !SMTP_APP_PASSWORD) throw new Error('El envío de correo no está configurado en el servidor');
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: { user: SMTP_USER, pass: SMTP_APP_PASSWORD },
  });
  await transporter.sendMail({ from: MAIL_FROM || SMTP_USER, to, subject: 'Confirma tu correo en Devvia', text: `Tu código de verificación es ${code}. Vence en 10 minutos.` });
};

module.exports = { sendVerificationCode };
