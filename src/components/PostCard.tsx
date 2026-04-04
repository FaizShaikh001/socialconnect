import React, { useState, useEffect, useRef } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Heart, MessageCircle, MoreHorizontal, Trash2, Edit2, Send } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { ConfirmModal } from './ConfirmModal';
import { EditPostModal } from './EditPostModal';

interface PostCardProps {
  post: any;
  onLikeToggle?: () => void;
  onPostUpdated?: (post: any) => void;
  onPostDeleted?: (postId: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({ post, onLikeToggle, onPostUpdated, onPostDeleted }) => {
  const { user } = useAuth();
  const [isLiked, setIsLiked] = useState(post.user_has_liked || false);
  const [likeCount, setLikeCount] = useState(post.like_count || 0);
  const [commentCount, setCommentCount] = useState(post.comment_count || 0);
  
  const [showMenu, setShowMenu] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!showComments) return;
    
    fetchComments();

    const channel = supabase
      .channel(`public:comments:post_id=eq.${post.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments', filter: `post_id=eq.${post.id}` },
        () => {
          fetchComments();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [showComments, post.id]);

  const fetchComments = async () => {
    setLoadingComments(true);
    try {
      const { data, error } = await supabase
        .from('comments')
        .select(`
          *,
          profiles:user_id (username, first_name, last_name, avatar_url)
        `)
        .eq('post_id', post.id)
        .order('created_at', { ascending: true });
        
      if (error) throw error;
      setComments(data || []);
      setCommentCount(data?.length || 0);
    } catch (error) {
      console.error('Error fetching comments:', error);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleLike = async () => {
    if (!user) return;
    try {
      if (isLiked) {
        await supabase.from('likes').delete().match({ post_id: post.id, user_id: user.id });
        setLikeCount(prev => prev - 1);
      } else {
        await supabase.from('likes').insert({ post_id: post.id, user_id: user.id });
        setLikeCount(prev => prev + 1);
        
        // Add notification
        if (post.author_id !== user.id) {
          await supabase.from('notifications').insert({
            user_id: post.author_id,
            actor_id: user.id,
            type: 'like',
            post_id: post.id
          });
        }
      }
      setIsLiked(!isLiked);
      if (onLikeToggle) onLikeToggle();
    } catch (error) {
      console.error('Error toggling like:', error);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const { error } = await supabase.from('posts').delete().eq('id', post.id);
      if (error) throw error;
      if (onPostDeleted) onPostDeleted(post.id);
    } catch (error) {
      console.error('Error deleting post:', error);
    } finally {
      setIsDeleting(false);
      setShowDeleteConfirm(false);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newComment.trim()) return;
    
    setSubmittingComment(true);
    try {
      const { error } = await supabase
        .from('comments')
        .insert({
          post_id: post.id,
          user_id: user.id,
          content: newComment.trim()
        });
        
      if (error) throw error;
      
      // Add notification
      if (post.author_id !== user.id) {
        await supabase.from('notifications').insert({
          user_id: post.author_id,
          actor_id: user.id,
          type: 'comment',
          post_id: post.id
        });
      }
      
      setNewComment('');
      fetchComments();
    } catch (error) {
      console.error('Error submitting comment:', error);
    } finally {
      setSubmittingComment(false);
    }
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-4 shadow-sm hover:shadow-md transition-shadow duration-200">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-full bg-gray-200 overflow-hidden ring-2 ring-gray-50">
            {post.profiles?.avatar_url ? (
              <img src={post.profiles.avatar_url} alt={post.profiles.username} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold">
                {post.profiles?.username?.charAt(0).toUpperCase() || '?'}
              </div>
            )}
          </div>
          <div>
            <p className="font-semibold text-gray-900 hover:underline cursor-pointer">
              {post.profiles?.first_name} {post.profiles?.last_name}
            </p>
            <p className="text-sm text-gray-500">
              @{post.profiles?.username} · {formatDistanceToNow(new Date(post.created_at))} ago
              {post.updated_at && post.updated_at !== post.created_at && ' (edited)'}
            </p>
          </div>
        </div>
        
        {user?.id === post.author_id && (
          <div className="relative" ref={menuRef}>
            <button 
              onClick={() => setShowMenu(!showMenu)} 
              className="p-2 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
            
            {showMenu && (
              <div className="absolute right-0 mt-1 w-36 bg-white rounded-xl shadow-lg py-1 z-10 border border-gray-100 overflow-hidden">
                <button 
                  onClick={() => { setShowEditModal(true); setShowMenu(false); }} 
                  className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors"
                >
                  <Edit2 className="w-4 h-4" /> Edit
                </button>
                <button 
                  onClick={() => { setShowDeleteConfirm(true); setShowMenu(false); }} 
                  className="w-full text-left px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" /> Delete
                </button>
              </div>
            )}
          </div>
        )}
      </div>
      
      <div className="mt-4">
        <p className="text-gray-800 whitespace-pre-wrap leading-relaxed">{post.content}</p>
        {post.image_url && (
          <div className="mt-4 rounded-2xl overflow-hidden border border-gray-100 bg-gray-50">
            <img src={post.image_url} alt="Post attachment" className="w-full h-auto max-h-[500px] object-contain" />
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-gray-100 flex items-center space-x-6 text-gray-500">
        <button 
          onClick={handleLike}
          className={`flex items-center space-x-2 group transition-colors ${isLiked ? 'text-red-500' : 'hover:text-red-500'}`}
        >
          <div className={`p-2 rounded-full group-hover:bg-red-50 transition-colors ${isLiked ? 'bg-red-50' : ''}`}>
            <Heart className={`w-5 h-5 ${isLiked ? 'fill-current' : ''}`} />
          </div>
          <span className="font-medium">{likeCount}</span>
        </button>
        <button 
          onClick={() => setShowComments(!showComments)}
          className={`flex items-center space-x-2 group transition-colors ${showComments ? 'text-blue-500' : 'hover:text-blue-500'}`}
        >
          <div className={`p-2 rounded-full group-hover:bg-blue-50 transition-colors ${showComments ? 'bg-blue-50' : ''}`}>
            <MessageCircle className={`w-5 h-5 ${showComments ? 'fill-current' : ''}`} />
          </div>
          <span className="font-medium">{commentCount}</span>
        </button>
      </div>

      {showComments && (
        <div className="mt-4 pt-4 border-t border-gray-100 animate-in fade-in slide-in-from-top-2 duration-200">
          <form onSubmit={handleCommentSubmit} className="flex gap-3 mb-6">
            <div className="w-8 h-8 rounded-full bg-gray-200 overflow-hidden flex-shrink-0 mt-1">
              <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold text-xs bg-gray-100">
                {user?.email?.charAt(0).toUpperCase() || '?'}
              </div>
            </div>
            <div className="flex-1 relative">
              <input 
                type="text" 
                value={newComment} 
                onChange={e => setNewComment(e.target.value)} 
                placeholder="Write a comment..." 
                className="w-full rounded-full border border-gray-300 px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none pr-12 transition-all" 
              />
              <button 
                type="submit" 
                disabled={!newComment.trim() || submittingComment} 
                className="absolute right-1.5 top-1.5 p-1.5 bg-blue-600 text-white rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="space-y-4">
            {loadingComments ? (
              <div className="flex justify-center py-4">
                <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
              </div>
            ) : comments.length > 0 ? (
              comments.map(comment => (
                <div key={comment.id} className="flex gap-3 text-sm group">
                  <div className="w-8 h-8 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                    {comment.profiles?.avatar_url ? (
                      <img src={comment.profiles.avatar_url} alt={comment.profiles.username} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold text-xs bg-gray-100">
                        {comment.profiles?.username?.charAt(0).toUpperCase() || '?'}
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="bg-gray-50 rounded-2xl px-4 py-2.5 inline-block max-w-full">
                      <span className="font-semibold text-gray-900 mr-2">{comment.profiles?.first_name} {comment.profiles?.last_name}</span>
                      <p className="text-gray-800 break-words mt-0.5">{comment.content}</p>
                    </div>
                    <div className="text-xs text-gray-400 mt-1 ml-2">
                      {formatDistanceToNow(new Date(comment.created_at))} ago
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center text-gray-500 text-sm py-4">No comments yet. Be the first to comment!</p>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
        title="Delete Post"
        message="Are you sure you want to delete this post? This action cannot be undone."
        confirmText="Delete"
        isDestructive={true}
        loading={isDeleting}
      />

      <EditPostModal
        isOpen={showEditModal}
        onClose={() => setShowEditModal(false)}
        post={post}
        onSave={(updatedPost) => {
          if (onPostUpdated) onPostUpdated(updatedPost);
        }}
      />
    </div>
  );
};
