<div align="center">

# 🇯🇲 JOCA

### **Jamaican Ottawa Community Association**

_A vibrant organization celebrating Jamaican culture and strengthening community ties in Ottawa_

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=for-the-badge&logo=prisma)](https://www.prisma.io/)

<img src="joca-app/public/logo.png" alt="JOCA Logo" width="200"/>

[🌐 Website](https://joca-bay.vercel.app) • [📧 Contact](mailto:jamaicanottawaassnn@yahoo.ca)

---

</div>

## Our Mission

> _Promoting **unity**, **cultural awareness**, and **empowerment** within the Jamaican and wider Caribbean community in Ottawa._

We aim to **preserve and share Jamaican heritage** while fostering collaboration, education, and social engagement across generations. JOCA is dedicated to celebrating Jamaican culture, supporting our community, and strengthening the connection between Jamaica and the Ottawa region.

---

## Tech Stack

| Category           | Technology                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| **Frontend**       | Next.js 16 (App Router) • React • TypeScript • Tailwind CSS • shadcn/ui    |
| **Content**        | Events and elections in Postgres, edited in `joca-app/prisma/seed.ts`      |
| **Database**       | Neon (Postgres) • Prisma ORM                                               |
| **Authentication** | Better Auth (email/password, sessions, email verification)                 |
| **Payments**       | Stripe (subscriptions via `@better-auth/stripe`)                           |
| **Email**          | Resend                                                                     |
| **Deployment**     | Vercel (`joca-app`) • Neon (database)                                      |

---

## Demo mode

This fork runs as a free public demo with sample data. Set `DEMO_MODE=true` on the deployment to show a demo banner and a **Try the demo** button on `/login`. The button signs the visitor in as a paid sample member who can vote. Each demo login resets that member and clears its votes. Leave `DEMO_MODE` unset for the real JOCA site. Setup steps are in [docs/DEPLOY.md](docs/DEPLOY.md).

---

## From sign-up to vote

The public demo starts you off as a paid member, with sign-up and payment turned off. These screenshots show the full path, captured from a local copy using Stripe test mode and Resend test addresses. No real money or personal details are involved.

<table>
<tr>
<td width="50%" valign="top"><b>1. Sign up and suggest a membership type</b><br><a href="docs/walkthrough/1-sign-up.png"><img src="docs/walkthrough/1-sign-up.png" alt="Sign up and suggest a membership type"></a></td>
<td width="50%" valign="top"><b>2. Verify the email address</b><br><a href="docs/walkthrough/2-verify-email.png"><img src="docs/walkthrough/2-verify-email.png" alt="Verify the email address"></a></td>
</tr>
<tr>
<td width="50%" valign="top"><b>3. Staff review the application and approve it</b><br><a href="docs/walkthrough/3-staff-review.png"><img src="docs/walkthrough/3-staff-review.png" alt="Staff review the application and approve it"></a></td>
<td width="50%" valign="top"><b>4. The member gets card and e-Transfer options by email</b><br><a href="docs/walkthrough/4-approval-email.png"><img src="docs/walkthrough/4-approval-email.png" alt="The member gets card and e-Transfer options by email"></a></td>
</tr>
<tr>
<td width="50%" valign="top"><b>5. The member chooses how to pay</b><br><a href="docs/walkthrough/5-payment-options.png"><img src="docs/walkthrough/5-payment-options.png" alt="The member chooses how to pay"></a></td>
<td width="50%" valign="top"><b>6. Card payment on Stripe Checkout (test card)</b><br><a href="docs/walkthrough/6-stripe-checkout.png"><img src="docs/walkthrough/6-stripe-checkout.png" alt="Card payment on Stripe Checkout (test card)"></a></td>
</tr>
<tr>
<td width="50%" valign="top"><b>7. The membership is active</b><br><a href="docs/walkthrough/7-payment-success.png"><img src="docs/walkthrough/7-payment-success.png" alt="The membership is active"></a></td>
<td width="50%" valign="top"><b>8. The member opens an election and picks a candidate</b><br><a href="docs/walkthrough/8-vote.png"><img src="docs/walkthrough/8-vote.png" alt="The member opens an election and picks a candidate"></a></td>
</tr>
<tr>
<td width="50%" valign="top"><b>9. One vote per member, recorded</b><br><a href="docs/walkthrough/9-voted.png"><img src="docs/walkthrough/9-voted.png" alt="One vote per member, recorded"></a></td>
<td width="50%"></td>
</tr>
</table>

---

## Repository layout

```text
JOCA/
├── joca-app/     # Next.js website
└── docs/         # ADRs, deploy guide, screenshots
```

## Documentation

| Doc | Purpose |
|-----|---------|
| [HANDOFF.md](HANDOFF.md) | Client ownership and service runbooks |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Local setup and production deploy |
| [AGENTS.md](AGENTS.md) | Notes for coding agents |
| [joca-app/.env.example](joca-app/.env.example) | Frontend environment variables |

---

## License

This project is licensed under the [GNU General Public License v3.0](LICENSE).
