'use client';

import { GoogleEnabled } from '@/app/providers';
import { useState, useEffect, useContext } from 'react';
import { Flag } from 'lucide-react';
import { signIn, useSession } from 'next-auth/react';
import { reportQuestion } from '@/lib/actions/reports';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';

const REQUIRE_AUTH_FOR_REPORTING = process.env['NEXT_PUBLIC_REQUIRE_AUTH_FOR_REPORTING'] === 'true';

interface ReportQuestionProps {
  week: number;
  questionNumber: number;
  questionText: React.ReactNode;
  variant?: 'practice' | 'quiz';
  requireAuth?: boolean; // override per-component
  courseCode: string;
}

export default function ReportQuestion({
  questionText,
  week,
  questionNumber,
  variant = 'practice',
  requireAuth,
  courseCode,
}: ReportQuestionProps) {
  const googleEnabled = useContext(GoogleEnabled);
  const shouldRequireAuth =
    typeof requireAuth === 'boolean' ? requireAuth : REQUIRE_AUTH_FOR_REPORTING;

  const { data: session } = useSession();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('incorrect');
  const [customReason, setCustomReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    show: boolean;
    title: string;
    description: string;
    variant?: 'default' | 'destructive';
  } | null>(null);

  useEffect(() => {
    if (toastMessage && toastMessage.show) {
      toast({
        title: toastMessage.title,
        description: toastMessage.description,
        variant: toastMessage.variant,
      });
      setToastMessage(prev => (prev ? { ...prev, show: false } : null));
    }
  }, [toastMessage, toast]);

  const handleSignIn = async (e: React.MouseEvent) => {
    e.preventDefault();
    await signIn('google', { callbackUrl: window.location.href });
  };

  const handleReport = async () => {
    if (shouldRequireAuth && !session) {
      setToastMessage({
        show: true,
        title: 'Authentication required',
        description: 'Please sign in with Google to report a question.',
        variant: 'destructive',
      });
      return;
    }

    const finalReason = reason === 'other' ? customReason : reason;
    if (reason === 'other' && !customReason.trim()) {
      setToastMessage({
        show: true,
        title: 'Error',
        description: 'Please provide a reason for your report.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const data = await reportQuestion(courseCode, week, questionNumber, finalReason);

      if (data.success) {
        setOpen(false);

        setTimeout(() => {
          setToastMessage({
            show: true,
            title: 'Report submitted',
            description: 'Thank you for your feedback. We will review this question.',
          });
        }, 200);
      } else if ('duplicate' in data && data.duplicate) {
        setToastMessage({
          show: true,
          title: 'Already reported',
          description: data?.message || 'This question has already been reported.',
          variant: 'destructive',
        });
      } else {
        throw new Error(data?.message || 'Failed to submit report');
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to submit report. Please try again later.';
      setToastMessage({
        show: true,
        title: 'Error',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (shouldRequireAuth && !googleEnabled) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="ml-2 inline-flex items-center text-xs transition-opacity duration-200 hover:opacity-100"
          title="Report issue with this question"
        >
          <Flag className="mr-1 h-3 w-3" />
          <span className="sr-only">Report</span>
        </button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] overflow-y-auto border border-gray-700 bg-gray-900 text-gray-100 shadow-xl">
        <DialogHeader>
          <DialogTitle className="text-gray-200">Report Question</DialogTitle>
          <DialogDescription className="text-gray-400">
            Help us improve by reporting issues with this question.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="rounded-md border border-gray-700 bg-gray-800/50 p-3">
            <div className="text-sm text-gray-300">{questionText}</div>
          </div>

          <div className="grid gap-2">
            <label htmlFor="reason" className="text-sm font-medium text-gray-300">
              Reason for reporting
            </label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger id="reason" className="border-gray-700 bg-gray-800 text-gray-200">
                <SelectValue placeholder="Select a reason" />
              </SelectTrigger>
              <SelectContent className="border-gray-700 bg-gray-800 text-gray-200">
                <SelectItem value="incorrect">Incorrect answer</SelectItem>
                <SelectItem value="confusing">Confusing question</SelectItem>
                <SelectItem value="duplicate">Duplicate question</SelectItem>
                <SelectItem value="inappropriate">Inappropriate content</SelectItem>
                <SelectItem value="other">Other (please specify)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {reason === 'other' && (
            <div className="grid gap-2">
              <label htmlFor="customReason" className="text-sm font-medium text-gray-300">
                Please specify the reason
              </label>
              <Textarea
                id="customReason"
                maxLength={1000}
                placeholder="Please explain the issue with this question..."
                value={customReason}
                onChange={e => setCustomReason(e.target.value)}
                className="border-gray-700 bg-gray-800/50 text-gray-200 placeholder:text-gray-500"
              />
            </div>
          )}

          {/* only show sign-in prompt if we really require auth */}
          {googleEnabled && shouldRequireAuth && !session && (
            <div className="flex flex-col items-center rounded-md border border-blue-800/50 bg-blue-900/30 p-4 text-sm text-blue-300">
              <p className="mb-3">You need to be signed in to report a question</p>
              <Button
                onClick={handleSignIn}
                className="bg-blue-600 font-medium text-white hover:bg-blue-700"
              >
                Sign in with Google
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            className="border-gray-700 hover:bg-gray-800 hover:text-gray-200"
          >
            Cancel
          </Button>
          <Button
            onClick={handleReport}
            disabled={isSubmitting || (shouldRequireAuth && !session)}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {isSubmitting ? 'Submitting...' : 'Submit Report'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
