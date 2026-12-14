"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader } from "@/components/ui/loader";
import { verifyEmail } from "@/lib/auth-client";
import { VERIFICATION_PASSWORD_HEADER } from "@/lib/auth-constants";
import { useIsMounted } from "@/lib/use-is-mounted";

export const ConfirmPassword = ({
  token,
  continueTo,
}: {
  token: string;
  continueTo: string;
}) => {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<{ code?: string; message: string }>();
  const [isLoading, setIsLoading] = useState(false);
  const isMounted = useIsMounted();

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError(undefined);
    const { error } = await verifyEmail({
      query: { token },
      fetchOptions: {
        // Header values are limited to Latin-1; a password is not.
        headers: {
          [VERIFICATION_PASSWORD_HEADER]: encodeURIComponent(password),
        },
      },
    });
    if (!error) {
      // A full load, so every part of the page sees the new session.
      window.location.assign(continueTo);
      return;
    }
    setError({
      code: error.code,
      message: error.message || "Your email could not be verified.",
    });
    setIsLoading(false);
  };

  return (
    <Card className="w-full max-w-md mx-auto my-12">
      <CardContent>
        <form onSubmit={onSubmit} className="flex flex-col gap-4 py-4">
          <h1 className="text-2xl font-bold">Verify your email</h1>
          <p className="text-muted-foreground">
            Enter the password you chose when you signed up.
          </p>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              disabled={!isMounted || isLoading}
            />
          </div>
          {error && (
            <div role="alert" className="text-sm text-red-500">
              <p>{error.message}</p>
              {error.code === "INVALID_PASSWORD" ? (
                <p>
                  If you don&apos;t recognise it, someone else may have used your
                  email.{" "}
                  <Link href="/signup" className="underline">
                    Sign up again
                  </Link>{" "}
                  with your own password.
                </p>
              ) : (
                <p>
                  <Link href="/login" className="underline">
                    Sign in
                  </Link>{" "}
                  to get a new link.
                </p>
              )}
            </div>
          )}
          {/* Off until the page is interactive, so early typing is not lost. */}
          <Button type="submit" disabled={!isMounted || isLoading}>
            {isLoading ? <Loader /> : "Verify email"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};
