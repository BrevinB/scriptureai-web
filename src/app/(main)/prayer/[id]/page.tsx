'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft,
  Heart,
  MoreHorizontal,
  Trash2,
  Calendar,
  Sparkles,
  Clock,
  CheckCircle2,
  BookOpen,
  Loader2,
  MessageCircle,
  Check,
  Wand2,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
  usePrayerRequest,
  useTogglePrayerFavorite,
  useDeletePrayerRequest,
  useAddPrayerSession,
  useMarkPrayerAnswered,
  useUpdatePrayerRequest,
} from '@/hooks/usePrayer';
import { getAuthHeaders, SubscriptionError } from '@/lib/api-client';
import type { PrayerCategory, RelatedScripture } from '@/types/models';

const CATEGORY_ICONS: Record<PrayerCategory, string> = {
  personal: '🧑',
  family: '🏠',
  friends: '👥',
  health: '❤️',
  work: '💼',
  church: '⛪',
  world: '🌍',
  thanksgiving: '🙏',
  guidance: '🧭',
  other: '⭐',
};

const CATEGORY_LABELS: Record<PrayerCategory, string> = {
  personal: 'Personal',
  family: 'Family',
  friends: 'Friends',
  health: 'Health',
  work: 'Work',
  church: 'Church',
  world: 'World',
  thanksgiving: 'Thanksgiving',
  guidance: 'Guidance',
  other: 'Other',
};

interface ScriptureSuggestion {
  id: string;
  reference: string;
  text: string;
  relevance: string;
}

export default function PrayerDetailPage() {
  const router = useRouter();
  const params = useParams();
  const prayerId = params.id as string;

  const [showAnswerDialog, setShowAnswerDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [testimony, setTestimony] = useState('');

  // Scripture suggestions state
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [showSuggestionsDialog, setShowSuggestionsDialog] = useState(false);
  const [suggestions, setSuggestions] = useState<ScriptureSuggestion[]>([]);
  const [selectedScriptures, setSelectedScriptures] = useState<RelatedScripture[]>([]);
  const [suggestionsError, setSuggestionsError] = useState<string | null>(null);

  const { data: prayer, isLoading } = usePrayerRequest(prayerId);
  const toggleFavorite = useTogglePrayerFavorite();
  const deletePrayer = useDeletePrayerRequest();
  const addSession = useAddPrayerSession();
  const markAnswered = useMarkPrayerAnswered();
  const updatePrayer = useUpdatePrayerRequest();

  const handleBack = () => {
    router.back();
  };

  const handleToggleFavorite = async () => {
    if (!prayer) return;
    try {
      await toggleFavorite.mutateAsync(prayer.id);
      toast({
        title: prayer.isFavorite ? 'Removed from favorites' : 'Added to favorites',
        description: prayer.isFavorite
          ? 'Prayer removed from your favorites'
          : 'Prayer added to your favorites',
      });
    } catch {
      toast({
        title: 'Failed to update favorite',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async () => {
    if (!prayer) return;
    try {
      await deletePrayer.mutateAsync(prayer.id);
      toast({
        title: 'Prayer deleted',
        description: 'The prayer has been removed from your journal',
      });
      router.push('/prayer');
    } catch {
      toast({
        title: 'Failed to delete prayer',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handlePrayed = async () => {
    if (!prayer) return;
    try {
      await addSession.mutateAsync({ prayerId: prayer.id });
      toast({
        title: 'Prayer recorded',
        description: `You've prayed for "${prayer.title}" ${prayer.prayerCount + 1} times`,
      });
    } catch {
      toast({
        title: 'Failed to record prayer',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleMarkAnswered = async () => {
    if (!prayer) return;
    try {
      await markAnswered.mutateAsync({ prayerId: prayer.id, testimony });
      toast({
        title: 'Prayer answered!',
        description: 'Your testimony has been saved. Praise God!',
      });
      setShowAnswerDialog(false);
      setTestimony('');
    } catch {
      toast({
        title: 'Failed to save testimony',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleStartChat = () => {
    // TODO: Navigate to chat with prayer context
    router.push('/chat');
  };

  const handleGetSuggestions = async () => {
    if (!prayer) return;

    setIsLoadingSuggestions(true);
    setSuggestionsError(null);
    setSelectedScriptures([...prayer.relatedScriptures]);

    try {
      const response = await fetch('/api/prayer/scriptures', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ prayerRequest: prayer.prayerDescription }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        // Handle subscription errors specially
        if (response.status === 403 && errorData.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(
            errorData.error || 'Scripture suggestions require a Pro subscription',
            errorData.feature || 'prayer_guidance'
          );
        }
        if (response.status === 401) {
          throw new Error('Please sign in to get scripture suggestions');
        }
        throw new Error(errorData.error || 'Failed to get suggestions');
      }

      const data = await response.json();
      setSuggestions(data.suggestions);
      setShowSuggestionsDialog(true);
    } catch (err) {
      setSuggestionsError(err instanceof Error ? err.message : 'Failed to get suggestions');
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  const handleToggleSuggestion = (suggestion: ScriptureSuggestion) => {
    const exists = selectedScriptures.some((s) => s.reference === suggestion.reference);
    if (exists) {
      setSelectedScriptures(selectedScriptures.filter((s) => s.reference !== suggestion.reference));
    } else {
      setSelectedScriptures([
        ...selectedScriptures,
        {
          id: crypto.randomUUID(),
          reference: suggestion.reference,
          text: suggestion.text,
        },
      ]);
    }
  };

  const handleSaveScriptures = async () => {
    if (!prayer) return;

    try {
      await updatePrayer.mutateAsync({
        prayerId: prayer.id,
        updates: { relatedScriptures: selectedScriptures },
      });
      toast({
        title: 'Scriptures saved',
        description: `${selectedScriptures.length} scripture${selectedScriptures.length !== 1 ? 's' : ''} linked to this prayer`,
      });
      setShowSuggestionsDialog(false);
    } catch {
      toast({
        title: 'Failed to save scriptures',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  if (isLoading) {
    return <PrayerDetailSkeleton />;
  }

  if (!prayer) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-muted-foreground">Prayer not found</p>
        <Button variant="link" onClick={handleBack}>
          Go back
        </Button>
      </div>
    );
  }

  const daysSinceCreated = Math.floor(
    (Date.now() - new Date(prayer.createdAt).getTime()) / (1000 * 60 * 60 * 24)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" onClick={handleBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h1 className="text-lg font-semibold">Prayer Details</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={handleToggleFavorite}>
              <Heart
                className={`mr-2 h-4 w-4 ${prayer.isFavorite ? 'fill-red-500 text-red-500' : ''}`}
              />
              {prayer.isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => setShowDeleteDialog(true)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Prayer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Prayer Header Card */}
      <Card className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{CATEGORY_ICONS[prayer.category] || '⭐'}</span>
            <div>
              <h2 className="text-xl font-bold">{prayer.title}</h2>
              <p className="text-sm text-muted-foreground">
                {CATEGORY_LABELS[prayer.category] || prayer.category}
              </p>
            </div>
          </div>
          <Badge
            variant="secondary"
            className={
              prayer.status === 'Answered'
                ? 'bg-green-500/10 text-green-600'
                : 'bg-orange-500/10 text-orange-600'
            }
          >
            {prayer.status === 'Answered' ? (
              <CheckCircle2 className="mr-1 h-3 w-3" />
            ) : (
              <Clock className="mr-1 h-3 w-3" />
            )}
            {prayer.status}
          </Badge>
        </div>
      </Card>

      {/* Prayer Description */}
      <Card className="p-4">
        <h3 className="mb-2 font-semibold">Prayer Request</h3>
        <p className="text-muted-foreground">{prayer.prayerDescription}</p>
      </Card>

      {/* Related Scriptures or Add Scriptures Button */}
      {prayer.relatedScriptures.length > 0 ? (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold">Related Scriptures</h3>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 text-blue-600"
              onClick={handleGetSuggestions}
              disabled={isLoadingSuggestions}
            >
              {isLoadingSuggestions ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Wand2 className="h-3 w-3" />
              )}
              Add More
            </Button>
          </div>
          <div className="space-y-3">
            {prayer.relatedScriptures.map((scripture: RelatedScripture) => (
              <div
                key={scripture.id}
                className="rounded-lg bg-blue-500/5 p-3"
              >
                <div className="mb-1 flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-blue-600" />
                  <span className="font-medium text-blue-600">
                    {scripture.reference}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">{scripture.text}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-500" />
            <h3 className="font-semibold">Scripture Suggestions</h3>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Get AI-powered Bible verse suggestions that relate to your prayer.
          </p>
          <Button
            variant="outline"
            className="mt-3 w-full gap-2 border-blue-200 text-blue-600 hover:bg-blue-50 hover:text-blue-700"
            onClick={handleGetSuggestions}
            disabled={isLoadingSuggestions}
          >
            {isLoadingSuggestions ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Finding Scriptures...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Get Scripture Suggestions
              </>
            )}
          </Button>
          {suggestionsError && (
            <p className="mt-2 text-sm text-destructive">{suggestionsError}</p>
          )}
        </Card>
      )}

      {/* Stats Row */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3 text-center">
          <Calendar className="mx-auto mb-1 h-5 w-5 text-blue-600" />
          <p className="text-lg font-bold">{daysSinceCreated}d</p>
          <p className="text-xs text-muted-foreground">
            {prayer.status === 'Ongoing' ? 'Praying for' : 'Total days'}
          </p>
        </Card>
        <Card className="p-3 text-center">
          <Sparkles className="mx-auto mb-1 h-5 w-5 text-blue-600" />
          <p className="text-lg font-bold">{prayer.prayerCount}</p>
          <p className="text-xs text-muted-foreground">Times prayed</p>
        </Card>
        <Card className="p-3 text-center">
          <Clock className="mx-auto mb-1 h-5 w-5 text-blue-600" />
          <p className="text-lg font-bold">
            {prayer.lastPrayedAt
              ? formatRelativeTime(prayer.lastPrayedAt)
              : '-'}
          </p>
          <p className="text-xs text-muted-foreground">Last prayed</p>
        </Card>
      </div>

      {/* Answered Testimony */}
      {prayer.status === 'Answered' && prayer.answeredTestimony && (
        <Card className="border-green-500/20 bg-green-500/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            <h3 className="font-semibold text-green-700">Answered Prayer Testimony</h3>
          </div>
          <p className="text-muted-foreground">{prayer.answeredTestimony}</p>
          {prayer.answeredAt && (
            <p className="mt-2 text-xs text-muted-foreground">
              Answered {formatDate(prayer.answeredAt)}
            </p>
          )}
        </Card>
      )}

      {/* Action Buttons */}
      {prayer.status === 'Ongoing' ? (
        <div className="space-y-3">
          <Button
            className="w-full gap-2"
            onClick={handlePrayed}
            disabled={addSession.isPending}
          >
            {addSession.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            I Prayed for This
          </Button>
          <Button
            variant="outline"
            className="w-full gap-2 border-green-500 text-green-600 hover:bg-green-50 hover:text-green-700"
            onClick={() => setShowAnswerDialog(true)}
          >
            <CheckCircle2 className="h-4 w-4" />
            Mark as Answered
          </Button>
          <Button
            variant="outline"
            className="w-full gap-2"
            onClick={handleStartChat}
          >
            <MessageCircle className="h-4 w-4" />
            Chat About This Prayer
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          className="w-full gap-2"
          onClick={handleStartChat}
        >
          <MessageCircle className="h-4 w-4" />
          Chat About This Prayer
        </Button>
      )}

      {/* Mark as Answered Dialog */}
      <Dialog open={showAnswerDialog} onOpenChange={setShowAnswerDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Answered Prayer</DialogTitle>
            <DialogDescription>
              Share how God answered your prayer. Your testimony can encourage
              others and remind you of God&apos;s faithfulness.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Describe how God answered this prayer..."
            value={testimony}
            onChange={(e) => setTestimony(e.target.value)}
            rows={5}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setShowAnswerDialog(false);
                setTestimony('');
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleMarkAnswered}
              disabled={!testimony.trim() || markAnswered.isPending}
              className="bg-green-600 hover:bg-green-700"
            >
              {markAnswered.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Save Testimony
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Prayer</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this prayer request? This action
              cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletePrayer.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Scripture Suggestions Dialog */}
      <Dialog open={showSuggestionsDialog} onOpenChange={setShowSuggestionsDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Scripture Suggestions</DialogTitle>
            <DialogDescription>
              Tap to add scriptures to your prayer request
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="max-h-[60vh]">
            <div className="space-y-3 pr-4">
              {suggestions.map((suggestion) => {
                const isSelected = selectedScriptures.some(
                  (s) => s.reference === suggestion.reference
                );
                return (
                  <button
                    key={suggestion.id}
                    type="button"
                    onClick={() => handleToggleSuggestion(suggestion)}
                    className={`w-full rounded-lg p-4 text-left transition-colors ${
                      isSelected
                        ? 'bg-blue-500/10 ring-1 ring-blue-500/20'
                        : 'bg-muted hover:bg-muted/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{suggestion.reference}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {suggestion.text}
                        </p>
                        <p className="mt-2 text-xs text-blue-600">
                          {suggestion.relevance}
                        </p>
                      </div>
                      <div className="shrink-0">
                        {isSelected ? (
                          <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-500 text-white">
                            <Check className="h-3 w-3" />
                          </div>
                        ) : (
                          <div className="h-5 w-5 rounded-full border-2 border-muted-foreground/30" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowSuggestionsDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveScriptures}
              disabled={updatePrayer.isPending}
            >
              {updatePrayer.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              Save Scriptures
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PrayerDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-10 w-10" />
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-10 w-10" />
      </div>
      <Card className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <div>
              <Skeleton className="h-6 w-40" />
              <Skeleton className="mt-1 h-4 w-24" />
            </div>
          </div>
          <Skeleton className="h-6 w-20" />
        </div>
      </Card>
      <Card className="p-4">
        <Skeleton className="mb-2 h-5 w-32" />
        <Skeleton className="h-20 w-full" />
      </Card>
      <div className="grid grid-cols-3 gap-3">
        <Card className="p-3">
          <Skeleton className="mx-auto h-16 w-full" />
        </Card>
        <Card className="p-3">
          <Skeleton className="mx-auto h-16 w-full" />
        </Card>
        <Card className="p-3">
          <Skeleton className="mx-auto h-16 w-full" />
        </Card>
      </div>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

function formatRelativeTime(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 60) return `${diffMins}m`;
  if (diffHours < 24) return `${diffHours}h`;
  if (diffDays < 7) return `${diffDays}d`;
  return `${Math.floor(diffDays / 7)}w`;
}

function formatDate(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}
