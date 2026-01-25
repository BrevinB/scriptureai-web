'use client';

import { useState, useMemo } from 'react';
import {
  Search,
  Star,
  ChevronDown,
  ChevronUp,
  Book,
  Languages,
  Trash2,
  Loader2,
  Lock,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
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
  useVerseStudies,
  useWordStudies,
  useCreateVerseStudy,
  useCreateWordStudy,
  useToggleVerseStudyFavorite,
  useToggleWordStudyFavorite,
  useDeleteVerseStudy,
  useDeleteWordStudy,
  useOriginalLanguage,
  useWordStudyLookup,
} from '@/hooks/useStudy';
import { useSubscription } from '@/hooks/useSubscription';
import { PaywallCard } from '@/components/subscription/PaywallView';
import type { VerseStudy, WordStudy } from '@/types/models';

const VERSE_EXAMPLES = [
  { ref: 'John 3:16', desc: "God's love" },
  { ref: 'Psalm 23:1', desc: 'The Shepherd' },
  { ref: 'Genesis 1:1', desc: 'Creation' },
  { ref: 'Romans 8:28', desc: 'All things for good' },
  { ref: 'Philippians 4:13', desc: 'Strength in Christ' },
  { ref: 'Proverbs 3:5', desc: 'Trust in the Lord' },
];

const WORD_EXAMPLES = [
  { term: 'love', desc: 'Agape' },
  { term: 'faith', desc: 'Pistis' },
  { term: 'grace', desc: 'Charis' },
  { term: 'peace', desc: 'Shalom/Eirene' },
  { term: 'G26', desc: 'Agape (Strong\'s)' },
  { term: 'H3068', desc: 'YHWH (Strong\'s)' },
];

export default function StudyPage() {
  const [activeTab, setActiveTab] = useState('verses');
  const [searchQuery, setSearchQuery] = useState('');

  // Subscription check
  const { hasGreekHebrewAccess, requirePro } = useSubscription();

  // Verse study state
  const [showVerseDialog, setShowVerseDialog] = useState(false);
  const [verseReference, setVerseReference] = useState('');
  const [expandedVerseId, setExpandedVerseId] = useState<string | null>(null);
  const [deleteVerseId, setDeleteVerseId] = useState<string | null>(null);

  // Word study state
  const [showWordDialog, setShowWordDialog] = useState(false);
  const [wordSearchTerm, setWordSearchTerm] = useState('');
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null);
  const [deleteWordId, setDeleteWordId] = useState<string | null>(null);

  // Data hooks
  const { data: verseStudies = [], isLoading: isLoadingVerses } = useVerseStudies();
  const { data: wordStudies = [], isLoading: isLoadingWords } = useWordStudies();

  // Mutation hooks
  const createVerseMutation = useCreateVerseStudy();
  const createWordMutation = useCreateWordStudy();
  const toggleVerseFavMutation = useToggleVerseStudyFavorite();
  const toggleWordFavMutation = useToggleWordStudyFavorite();
  const deleteVerseMutation = useDeleteVerseStudy();
  const deleteWordMutation = useDeleteWordStudy();

  // API hooks
  const originalLanguageMutation = useOriginalLanguage();
  const wordStudyLookupMutation = useWordStudyLookup();

  // Filter studies by search
  const filteredVerseStudies = useMemo(() => {
    if (!searchQuery.trim()) return verseStudies;
    const query = searchQuery.toLowerCase();
    return verseStudies.filter(
      (s) =>
        s.reference.toLowerCase().includes(query) ||
        s.verseText.toLowerCase().includes(query)
    );
  }, [verseStudies, searchQuery]);

  const filteredWordStudies = useMemo(() => {
    if (!searchQuery.trim()) return wordStudies;
    const query = searchQuery.toLowerCase();
    return wordStudies.filter(
      (s) =>
        s.searchTerm.toLowerCase().includes(query) ||
        s.originalWord.toLowerCase().includes(query) ||
        s.strongsNumber.toLowerCase().includes(query)
    );
  }, [wordStudies, searchQuery]);

  // Handlers
  const handleVerseLookup = async () => {
    if (!verseReference.trim()) return;

    try {
      // For now, we'll use a placeholder verse text
      // In production, you'd fetch the actual verse text from a Bible API
      const verseText = `[Verse text for ${verseReference}]`;

      const result = await originalLanguageMutation.mutateAsync({
        reference: verseReference,
        verseText,
      });

      await createVerseMutation.mutateAsync({
        reference: verseReference,
        translation: 'ESV',
        verseText,
        originalText: result.originalText,
        transliteration: result.transliteration,
        wordBreakdown: result.wordBreakdown,
      });

      toast({
        title: 'Verse study created',
        description: `"${verseReference}" has been added to your studies`,
      });

      setShowVerseDialog(false);
      setVerseReference('');
    } catch (error) {
      console.error('Failed to look up verse:', error);
      toast({
        title: 'Failed to look up verse',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleWordLookup = async () => {
    if (!wordSearchTerm.trim()) return;

    try {
      const result = await wordStudyLookupMutation.mutateAsync(wordSearchTerm);

      await createWordMutation.mutateAsync({
        searchTerm: result.searchTerm,
        strongsNumber: result.strongsNumber,
        originalWord: result.originalWord,
        transliteration: result.transliteration,
        definition: result.definition,
        occurrences: result.occurrences,
        relatedVerses: result.relatedVerses,
      });

      toast({
        title: 'Word study created',
        description: `"${wordSearchTerm}" has been added to your studies`,
      });

      setShowWordDialog(false);
      setWordSearchTerm('');
    } catch (error) {
      console.error('Failed to look up word:', error);
      toast({
        title: 'Failed to look up word',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteVerse = async () => {
    if (!deleteVerseId) return;
    try {
      await deleteVerseMutation.mutateAsync(deleteVerseId);
      toast({
        title: 'Verse study deleted',
        description: 'The verse study has been removed',
      });
      setDeleteVerseId(null);
    } catch {
      toast({
        title: 'Failed to delete verse study',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const handleDeleteWord = async () => {
    if (!deleteWordId) return;
    try {
      await deleteWordMutation.mutateAsync(deleteWordId);
      toast({
        title: 'Word study deleted',
        description: 'The word study has been removed',
      });
      setDeleteWordId(null);
    } catch {
      toast({
        title: 'Failed to delete word study',
        description: 'Please try again',
        variant: 'destructive',
      });
    }
  };

  const isLookingUp = originalLanguageMutation.isPending || createVerseMutation.isPending;
  const isWordLookingUp = wordStudyLookupMutation.isPending || createWordMutation.isPending;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Greek & Hebrew Study</h1>
        <Button
          size="sm"
          className="gap-2"
          onClick={() => {
            // Check Pro access before showing dialog
            if (!requirePro('greekHebrew')) return;

            if (activeTab === 'verses') {
              setShowVerseDialog(true);
            } else {
              setShowWordDialog(true);
            }
          }}
        >
          {!hasGreekHebrewAccess && <Lock className="h-3 w-3" />}
          <Search className="h-4 w-4" />
          {activeTab === 'verses' ? 'Look Up Verse' : 'Look Up Word'}
        </Button>
      </div>

      {/* Pro Feature Banner (for free users) */}
      {!hasGreekHebrewAccess && (
        <PaywallCard reason={{ type: 'featureLimit', reason: 'greekHebrewLocked' }} />
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-primary">
            {isLoadingVerses ? '-' : verseStudies.length}
          </p>
          <p className="text-xs text-muted-foreground">Verse Studies</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-2xl font-bold text-blue-600">
            {isLoadingWords ? '-' : wordStudies.length}
          </p>
          <p className="text-xs text-muted-foreground">Word Studies</p>
        </Card>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search studies..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="verses" className="gap-1">
            <Book className="h-3 w-3" />
            Verse Lookup
          </TabsTrigger>
          <TabsTrigger value="words" className="gap-1">
            <Languages className="h-3 w-3" />
            Word Study
          </TabsTrigger>
        </TabsList>

        <TabsContent value="verses" className="mt-4">
          <VerseStudyList
            studies={filteredVerseStudies}
            isLoading={isLoadingVerses}
            expandedId={expandedVerseId}
            onToggleExpand={(id) =>
              setExpandedVerseId(expandedVerseId === id ? null : id)
            }
            onToggleFavorite={(id) => toggleVerseFavMutation.mutate(id)}
            onDelete={(id) => setDeleteVerseId(id)}
          />
        </TabsContent>

        <TabsContent value="words" className="mt-4">
          <WordStudyList
            studies={filteredWordStudies}
            isLoading={isLoadingWords}
            expandedId={expandedWordId}
            onToggleExpand={(id) =>
              setExpandedWordId(expandedWordId === id ? null : id)
            }
            onToggleFavorite={(id) => toggleWordFavMutation.mutate(id)}
            onDelete={(id) => setDeleteWordId(id)}
          />
        </TabsContent>
      </Tabs>

      {/* New Verse Study Dialog */}
      <Dialog open={showVerseDialog} onOpenChange={setShowVerseDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Look Up Verse</DialogTitle>
            <DialogDescription>
              Enter a Bible verse reference to see its original Greek or Hebrew text
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="e.g., John 3:16"
              value={verseReference}
              onChange={(e) => setVerseReference(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleVerseLookup()}
            />
            <div>
              <p className="mb-2 text-sm text-muted-foreground">Popular verses:</p>
              <div className="flex flex-wrap gap-2">
                {VERSE_EXAMPLES.map((ex) => (
                  <Badge
                    key={ex.ref}
                    variant="secondary"
                    className="cursor-pointer hover:bg-primary/20"
                    onClick={() => setVerseReference(ex.ref)}
                  >
                    {ex.ref}
                  </Badge>
                ))}
              </div>
            </div>
            {originalLanguageMutation.error && (
              <p className="text-sm text-destructive">
                {originalLanguageMutation.error.message}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowVerseDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleVerseLookup}
              disabled={!verseReference.trim() || isLookingUp}
            >
              {isLookingUp ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Looking up...
                </>
              ) : (
                'Look Up'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Word Study Dialog */}
      <Dialog open={showWordDialog} onOpenChange={setShowWordDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Word Study</DialogTitle>
            <DialogDescription>
              Search by English word, Greek/Hebrew word, or Strong&apos;s number
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              placeholder="e.g., love, agape, G26"
              value={wordSearchTerm}
              onChange={(e) => setWordSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleWordLookup()}
            />
            <div>
              <p className="mb-2 text-sm text-muted-foreground">Popular searches:</p>
              <div className="flex flex-wrap gap-2">
                {WORD_EXAMPLES.map((ex) => (
                  <Badge
                    key={ex.term}
                    variant="secondary"
                    className="cursor-pointer hover:bg-primary/20"
                    onClick={() => setWordSearchTerm(ex.term)}
                  >
                    {ex.term}
                  </Badge>
                ))}
              </div>
            </div>
            {wordStudyLookupMutation.error && (
              <p className="text-sm text-destructive">
                {wordStudyLookupMutation.error.message}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowWordDialog(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleWordLookup}
              disabled={!wordSearchTerm.trim() || isWordLookingUp}
            >
              {isWordLookingUp ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Looking up...
                </>
              ) : (
                'Look Up'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Verse Confirmation */}
      <AlertDialog open={!!deleteVerseId} onOpenChange={() => setDeleteVerseId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Verse Study?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this verse study. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteVerse}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Word Confirmation */}
      <AlertDialog open={!!deleteWordId} onOpenChange={() => setDeleteWordId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Word Study?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this word study. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteWord}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ============================================
// Verse Study List Component
// ============================================

interface VerseStudyListProps {
  studies: VerseStudy[];
  isLoading: boolean;
  expandedId: string | null;
  onToggleExpand: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
}

function VerseStudyList({
  studies,
  isLoading,
  expandedId,
  onToggleExpand,
  onToggleFavorite,
  onDelete,
}: VerseStudyListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-48" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    );
  }

  if (studies.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <Book className="mx-auto mb-4 h-12 w-12 opacity-50" />
        <p>No verse studies yet</p>
        <p className="text-sm">Look up a verse to see its original language</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-[calc(100vh-480px)]">
      <div className="space-y-3">
        {studies.map((study) => {
          const isExpanded = expandedId === study.id;
          return (
            <Card key={study.id}>
              <CardHeader
                className="cursor-pointer p-4"
                onClick={() => onToggleExpand(study.id)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">{study.reference}</CardTitle>
                      {study.isFavorite && (
                        <Star className="h-3 w-3 shrink-0 fill-yellow-500 text-yellow-500" />
                      )}
                    </div>
                    <CardDescription className="mt-1 line-clamp-1">
                      {study.verseText}
                    </CardDescription>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatRelativeTime(study.createdAt)}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                </div>
              </CardHeader>
              {isExpanded && (
                <CardContent className="border-t px-4 pb-4 pt-4">
                  <div className="space-y-4">
                    {/* Original Text */}
                    <div>
                      <p className="mb-1 text-xs font-medium text-muted-foreground">
                        Original Text
                      </p>
                      <p className="font-serif text-lg">{study.originalText}</p>
                      <p className="mt-1 text-sm italic text-muted-foreground">
                        {study.transliteration}
                      </p>
                    </div>

                    {/* Word Breakdown */}
                    {study.wordBreakdown.length > 0 && (
                      <div>
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          Word Breakdown
                        </p>
                        <div className="space-y-2">
                          {study.wordBreakdown.map((word, idx) => (
                            <div
                              key={word.id || idx}
                              className="rounded-md bg-muted/50 p-2"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-serif">{word.original}</span>
                                <span className="text-sm text-muted-foreground">
                                  ({word.transliteration})
                                </span>
                                {word.strongs && (
                                  <Badge variant="outline" className="text-xs text-blue-600">
                                    {word.strongs}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1 text-sm">{word.meaning}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(study.id);
                        }}
                      >
                        <Star
                          className={`mr-2 h-4 w-4 ${
                            study.isFavorite
                              ? 'fill-yellow-500 text-yellow-500'
                              : ''
                          }`}
                        />
                        {study.isFavorite ? 'Unfavorite' : 'Favorite'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(study.id);
                        }}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </ScrollArea>
  );
}

// ============================================
// Word Study List Component
// ============================================

interface WordStudyListProps {
  studies: WordStudy[];
  isLoading: boolean;
  expandedId: string | null;
  onToggleExpand: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
}

function WordStudyList({
  studies,
  isLoading,
  expandedId,
  onToggleExpand,
  onToggleFavorite,
  onDelete,
}: WordStudyListProps) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-4 w-40" />
                </div>
                <Skeleton className="h-8 w-8 rounded-full" />
              </div>
            </CardHeader>
          </Card>
        ))}
      </div>
    );
  }

  if (studies.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <Languages className="mx-auto mb-4 h-12 w-12 opacity-50" />
        <p>No word studies yet</p>
        <p className="text-sm">Search for a word to learn its original meaning</p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-[calc(100vh-480px)]">
      <div className="space-y-3">
        {studies.map((study) => {
          const isExpanded = expandedId === study.id;
          return (
            <Card key={study.id}>
              <CardHeader
                className="cursor-pointer p-4"
                onClick={() => onToggleExpand(study.id)}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">{study.searchTerm}</CardTitle>
                      {study.isFavorite && (
                        <Star className="h-3 w-3 shrink-0 fill-yellow-500 text-yellow-500" />
                      )}
                      {study.strongsNumber && (
                        <Badge variant="outline" className="text-xs text-blue-600">
                          {study.strongsNumber}
                        </Badge>
                      )}
                    </div>
                    <CardDescription className="mt-1">
                      <span className="font-serif">{study.originalWord}</span>
                      <span className="ml-2 text-muted-foreground">
                        ({study.transliteration})
                      </span>
                    </CardDescription>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {study.occurrences} occurrences &bull;{' '}
                      {formatRelativeTime(study.createdAt)}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="h-5 w-5 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground" />
                  )}
                </div>
              </CardHeader>
              {isExpanded && (
                <CardContent className="border-t px-4 pb-4 pt-4">
                  <div className="space-y-4">
                    {/* Definition */}
                    <div>
                      <p className="mb-1 text-xs font-medium text-muted-foreground">
                        Definition
                      </p>
                      <p>{study.definition}</p>
                    </div>

                    {/* Related Verses */}
                    {study.relatedVerses.length > 0 && (
                      <div>
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                          Related Verses ({study.relatedVerses.length})
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {study.relatedVerses.slice(0, 5).map((verse, idx) => (
                            <Badge key={idx} variant="secondary">
                              {verse}
                            </Badge>
                          ))}
                          {study.relatedVerses.length > 5 && (
                            <Badge variant="outline">
                              +{study.relatedVerses.length - 5} more
                            </Badge>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(study.id);
                        }}
                      >
                        <Star
                          className={`mr-2 h-4 w-4 ${
                            study.isFavorite
                              ? 'fill-yellow-500 text-yellow-500'
                              : ''
                          }`}
                        />
                        {study.isFavorite ? 'Unfavorite' : 'Favorite'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(study.id);
                        }}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </ScrollArea>
  );
}

function formatRelativeTime(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return d.toLocaleDateString();
}
