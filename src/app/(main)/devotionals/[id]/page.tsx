'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Heart,
  CheckCircle2,
  Trash2,
  MoreVertical,
  BookOpen,
  Lightbulb,
  HandHeart,
  MessageCircleQuestion,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  useDevotional,
  useToggleDevotionalFavorite,
  useCompleteDevotional,
  useDeleteDevotional,
} from '@/hooks/useDevotional';

export default function DevotionalDetailPage() {
  const params = useParams();
  const router = useRouter();
  const devotionalId = params.id as string;

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const { data: devotional, isLoading } = useDevotional(devotionalId);
  const toggleFavorite = useToggleDevotionalFavorite();
  const completeDevotional = useCompleteDevotional();
  const deleteDevotional = useDeleteDevotional();

  const handleBack = () => {
    router.back();
  };

  const handleToggleFavorite = () => {
    if (devotional) {
      toggleFavorite.mutate(devotional.id);
    }
  };

  const handleMarkComplete = () => {
    if (devotional && !devotional.isCompleted) {
      completeDevotional.mutate(devotional.id);
    }
  };

  const handleDelete = async () => {
    if (devotional) {
      await deleteDevotional.mutateAsync(devotional.id);
      router.push('/devotionals');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        {/* Header skeleton */}
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-6 w-48" />
        </div>
        {/* Content skeletons */}
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!devotional) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground">Devotional not found</p>
        <Button variant="link" onClick={() => router.push('/devotionals')}>
          Back to Devotionals
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={handleBack}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold">{devotional.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="secondary">{devotional.topic}</Badge>
              {devotional.seriesTitle && devotional.dayNumber && (
                <span className="text-sm text-muted-foreground">
                  Day {devotional.dayNumber} of {devotional.totalDays}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleFavorite}
            disabled={toggleFavorite.isPending}
          >
            <Heart
              className={`h-5 w-5 ${
                devotional.isFavorite ? 'fill-red-500 text-red-500' : ''
              }`}
            />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={handleMarkComplete}
                disabled={devotional.isCompleted || completeDevotional.isPending}
              >
                <CheckCircle2 className="mr-2 h-4 w-4" />
                {devotional.isCompleted ? 'Completed' : 'Mark as Complete'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setShowDeleteDialog(true)}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1 pt-4">
        <div className="space-y-6 pb-8">
          {/* Completion banner */}
          {devotional.isCompleted && (
            <div className="flex items-center gap-2 rounded-lg bg-green-500/10 p-3 text-green-600 dark:text-green-400">
              <CheckCircle2 className="h-5 w-5" />
              <span className="text-sm font-medium">
                Completed{' '}
                {devotional.completedAt
                  ? new Date(devotional.completedAt).toLocaleDateString()
                  : ''}
              </span>
            </div>
          )}

          {/* Scripture */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-primary" />
                Scripture
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-2 font-semibold text-primary">
                {devotional.scripture}
              </p>
              <p className="italic text-muted-foreground">
                &ldquo;{devotional.scriptureText}&rdquo;
              </p>
            </CardContent>
          </Card>

          {/* Reflection */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="h-4 w-4 text-yellow-500" />
                Reflection
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap leading-relaxed">
                {devotional.reflection}
              </p>
            </CardContent>
          </Card>

          {/* Application */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Lightbulb className="h-4 w-4 text-blue-500" />
                Application
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap leading-relaxed">
                {devotional.application}
              </p>
            </CardContent>
          </Card>

          {/* Prayer */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <HandHeart className="h-4 w-4 text-purple-500" />
                Prayer
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap italic leading-relaxed">
                {devotional.prayer}
              </p>
            </CardContent>
          </Card>

          {/* Reflection Questions */}
          {devotional.questions && devotional.questions.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MessageCircleQuestion className="h-4 w-4 text-teal-500" />
                  Reflection Questions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="list-decimal space-y-3 pl-5">
                  {devotional.questions.map((question, index) => (
                    <li key={index} className="leading-relaxed">
                      {question}
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}

          {/* Mark Complete Button */}
          {!devotional.isCompleted && (
            <Button
              className="w-full gap-2"
              size="lg"
              onClick={handleMarkComplete}
              disabled={completeDevotional.isPending}
            >
              {completeDevotional.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Mark as Complete
            </Button>
          )}
        </div>
      </ScrollArea>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Devotional</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &ldquo;{devotional.title}&rdquo;? This
              action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteDevotional.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                'Delete'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
