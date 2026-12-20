import React, { useState } from 'react';
import { useTranslation } from "@/hooks/useTranslation";
import { useLocation, Link } from 'wouter';
import { trpc } from '@/lib/trpc';
import { Button } from '@complianceos/ui/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@complianceos/ui/ui/card';
import { Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Label } from '@complianceos/ui/ui/label';
import { Input } from '@complianceos/ui/ui/input';
import { useBranding } from '@/config/branding';

import { ui } from "@/i18n/ui";
export default function AcceptInvite() {
    const { t } = useTranslation('settings');
    const searchParams = new URLSearchParams(window.location.search);
    const token = searchParams.get('token');
    const [, navigate] = useLocation();

    const { signIn } = useAuth();
    const { appName, logoUrl, primaryColor } = useBranding();
    const [formData, setFormData] = useState({ name: '', password: '' });
    const [isSubmitting, setIsSubmitting] = useState(false);

    const acceptMutation = trpc.users.acceptInvitation.useMutation({
        onSuccess: async () => {
            toast.success(ui("accountCreatedSuccessfullySigningIn"));
            try {
                // We don't have the email in the form, so we can't auto-login unless we ask for it or get it back.
                // The mutation returns { success: true }.
                // We should probably ask the user to login or redirect to login.
                // Or we can return the email from the mutation.
                // For now, redirect to login.
                toast.success(ui("pleaseSignInWithYourEmailAndNew"));
                navigate('/auth/login');
            } catch (e) {
                navigate('/auth/login');
            }
        },
        onError: (err) => {
            if (err.data?.code === 'CONFLICT') {
                toast.error(err.message, {
                    action: {
                        label: ui("settings:chrome.signInButton"),
                        onClick: () => navigate('/auth/login')
                    },
                    duration: 10000
                });
            } else {
                toast.error(err.message);
            }
            setIsSubmitting(false);
        }
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!token) return;
        setIsSubmitting(true);
        acceptMutation.mutate({
            token,
            name: formData.name,
            password: formData.password
        });
    };

    if (!token) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
                <Card className="max-w-md w-full border-none shadow-xl">
                    <CardHeader className="text-center">
                        <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
                        <CardTitle className="text-2xl font-bold">{t("chrome.invalidInvitation")}</CardTitle>
                        <CardDescription>
                            {ui("thisInvitationLinkIsMissingAValidSecurity")}
                        </CardDescription>
                    </CardHeader>
                    <CardFooter>
                        <Button asChild className="w-full">
                            <Link to="/auth/login">{ui("goToLogin")}</Link>
                        </Button>
                    </CardFooter>
                </Card>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
            <Card className="max-w-md w-full border-none shadow-xl overflow-hidden">
                <div className="h-2" style={{ backgroundColor: primaryColor || '#2563eb' }} />
                <CardHeader className="text-center">
                    {logoUrl ? (
                        <div className="mx-auto mb-4 flex items-center justify-center">
                            <img src={logoUrl} alt={appName} className="h-12 w-auto object-contain" />
                        </div>
                    ) : (
                        <div className="mx-auto bg-blue-50 h-16 w-16 rounded-full flex items-center justify-center mb-4">
                            <CheckCircle2 className="h-10 text-blue-600" />
                        </div>
                    )}
                    <CardTitle className="text-2xl font-bold text-slate-900">
                        {ui("acceptInvitation")}
                    </CardTitle>
                    <CardDescription>
                        {appName && appName !== 'GRCompliance'
                            ? `Set up your account to join ${appName}`
                            : ui("setUpYourAccountToJoinGrcompliance")}
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">{ui("employees:fullName")}</Label>
                            <Input
                                id="name"
                                placeholder={ui("johnDoe")}
                                value={formData.name}
                                onChange={e => setFormData(d => ({ ...d, name: e.target.value }))}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="password">{ui("createPassword")}</Label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="••••••••"
                                value={formData.password}
                                onChange={e => setFormData(d => ({ ...d, password: e.target.value }))}
                                minLength={6}
                                required
                            />
                            <p className="text-xs text-slate-500">
                                {ui("mustBeAtLeast6CharactersLong")}
                            </p>
                        </div>

                        {acceptMutation.error?.data?.code === 'CONFLICT' && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-4 flex gap-3">
                                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                                <div className="space-y-2">
                                    <p className="text-sm font-bold text-amber-900">{ui("accountFound")}</p>
                                    <p className="text-xs text-amber-700 leading-relaxed">
                                        {ui("anAccountWithThisEmailAlreadyExistsPlease")}
                                    </p>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="w-full border-amber-200 hover:bg-amber-100 text-amber-900 font-bold"
                                        onClick={() => navigate('/auth/login')}
                                    >
                                        {ui("settings:chrome.signInButton")}
                                    </Button>
                                </div>
                            </div>
                        )}

                        <Button
                            type="submit"
                            className="w-full h-11 bg-blue-600 hover:bg-blue-700 font-semibold"
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    {ui("creatingAccount")}
                                </>
                            ) : ui("settings:chrome.createAccount")}
                        </Button>
                    </form>
                </CardContent>
                <CardFooter className="bg-slate-50 border-t border-slate-100 p-4 justify-center">
                    <Button asChild variant="link" className="text-slate-500 text-xs">
                        <Link to="/auth/login">{ui("settings:chrome.alreadyAccount")}</Link>
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}
