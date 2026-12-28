import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@complianceos/ui/ui/dialog";
import { Button } from "@complianceos/ui/ui/button";
import { Input } from "@complianceos/ui/ui/input";
import { Textarea } from "@complianceos/ui/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@complianceos/ui/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@complianceos/ui/ui/form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { trpc } from "@/lib/trpc";
import { MessageSquarePlus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useClientContext } from "@/contexts/ClientContext";
import { toast } from "sonner";
import { useLocation } from "wouter";

import { ui } from "@/i18n/ui";
const formSchema = z.object({
    type: z.enum(['bug', 'feature', 'improvement']),
    title: z.string().min(1, "Title is required").max(255),
    description: z.string().min(10, "Please provide more details"),
});

export const OPEN_FEEDBACK_EVENT = "grc:open-feedback";

export function openSystemFeedbackModal() {
    if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(OPEN_FEEDBACK_EVENT));
    }
}

export function SystemFeedbackModal() {
    const { session } = useAuth();
    const { selectedClientId } = useClientContext();
    const [location] = useLocation();
    const [open, setOpen] = useState(false);
    const utils = trpc.useUtils();

    useEffect(() => {
        const handler = () => setOpen(true);
        window.addEventListener(OPEN_FEEDBACK_EVENT, handler);
        return () => window.removeEventListener(OPEN_FEEDBACK_EVENT, handler);
    }, []);

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            type: 'bug',
            title: "",
            description: "",
        },
    });

    const submitMutation = trpc.feedback.submit.useMutation({
        onSuccess: () => {
            toast.success(ui("feedbackSubmittedSuccessfullyThankYou"));
            setOpen(false);
            form.reset();
            void utils.feedback.list.invalidate();
        },
        onError: (e) => {
            toast.error(ui("failedToSubmitFeedback"), { description: e.message || ui("pleaseTryAgain") });
        }
    });

    if (!session) return null;

    const onSubmit = (values: z.infer<typeof formSchema>) => {
        submitMutation.mutate({
            ...values,
            url: window.location.href,
            clientId: selectedClientId || undefined,
        });
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{ui("submitFeedbackOrReportBug")}</DialogTitle>
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
                        <FormField
                            control={form.control}
                            name="type"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{ui("feedbackType")}</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder={ui("selectType")} />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="bug">{ui("reportABug")}</SelectItem>
                                            <SelectItem value="feature">{ui("requestAFeature")}</SelectItem>
                                            <SelectItem value="improvement">{ui("suggestAnImprovement")}</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="title"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{ui("training:boardRegister.resolutionTitle")}</FormLabel>
                                    <FormControl>
                                        <Input placeholder={ui("briefSummary")} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{ui("common:common.description")}</FormLabel>
                                    <FormControl>
                                        <Textarea
                                            placeholder={ui("pleaseProvideDetailsAboutTheBugOrYour")}
                                            className="min-h-[120px]"
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <div className="flex justify-end pt-4 gap-2">
                            <Button type="button" variant="outline" onClick={() => setOpen(false)}>{ui("common:common.cancel")}</Button>
                            <Button type="submit" disabled={submitMutation.isPending}>
                                {submitMutation.isPending ? ui("submitting") : ui("common:common.submit")}
                            </Button>
                        </div>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
}
