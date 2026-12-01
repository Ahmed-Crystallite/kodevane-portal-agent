import type { Metadata } from "next";
import Link from "next/link";
import { getLayout } from "@/lib/db";
import { login } from "../actions";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  bad: "Invalid user ID or password.",
  busy: "Too many attempts. Please wait a few minutes.",
};

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  const layout = await getLayout();
  const e = (await searchParams).e;
  const error = typeof e === "string" ? ERRORS[e] : undefined;

  if (layout === "redesign") {
    return (
      <div className="hs hs-new hs-new-login">
        <form action={login} className="hs-new-card">
          <span className="hs-new-brand">halden<b>supply</b></span>
          <h1>Welcome back</h1>
          {error && <p className="hs-err">{error}</p>}
          <label htmlFor="login-email">Email address</label>
          <input id="login-email" name="email" type="email" autoComplete="username" required />
          <label htmlFor="login-passcode">Passcode</label>
          <input id="login-passcode" name="passcode" type="password" autoComplete="current-password" required />
          <button type="submit" className="hs-new-btn">Continue</button>
          <p className="hs-new-small">
            Visiting from Kodevane? <Link href="/">Back to the demo</Link>
          </p>
        </form>
      </div>
    );
  }

  return (
    <div className="hs hs-classic">
      <div className="hs-banner hs-banner-solo">
        <span className="hs-logo">HALDEN SUPPLY</span> <span className="hs-sub">Trade Partner Portal v3.2</span>
      </div>
      <form action={login} className="hs-login">
        <fieldset>
          <legend>Partner Sign In</legend>
          {error && <p className="hs-err">{error}</p>}
          <table>
            <tbody>
              <tr>
                <td><label htmlFor="userid">User ID:</label></td>
                <td><input id="userid" name="userid" type="text" size={28} autoComplete="username" required /></td>
              </tr>
              <tr>
                <td><label htmlFor="pwd">Password:</label></td>
                <td><input id="pwd" name="pwd" type="password" size={28} autoComplete="current-password" required /></td>
              </tr>
              <tr>
                <td />
                <td><input type="submit" value="Sign In" className="hs-btn" /></td>
              </tr>
            </tbody>
          </table>
          <p className="hs-small">Forgot your password? Contact your account manager. <Link href="/">Kodevane demo</Link></p>
        </fieldset>
      </form>
    </div>
  );
}
