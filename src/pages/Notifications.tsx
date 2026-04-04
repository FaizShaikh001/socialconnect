import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { formatDistanceToNow } from 'date-fns';
import { Heart, MessageCircle, UserPlus, Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Notifications() {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    fetchNotifications();

    const channel = supabase
      .channel(`public:notifications:user_id=eq.${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select(`
          *,
          actor:actor_id (id, username, first_name, last_name, avatar_url),
          post:post_id (content)
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setNotifications(data || []);
      
      // Mark as read
      const unreadIds = data?.filter(n => !n.is_read).map(n => n.id) || [];
      if (unreadIds.length > 0) {
        await supabase
          .from('notifications')
          .update({ is_read: true })
          .in('id', unreadIds);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-8">
      <div className="flex items-center gap-3 mb-6">
        <Bell className="w-6 h-6 text-blue-600" />
        <h1 className="text-2xl font-bold text-gray-900">Notifications</h1>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        {notifications.length > 0 ? (
          <div className="divide-y divide-gray-100">
            {notifications.map((notification) => (
              <div 
                key={notification.id} 
                className={`p-4 hover:bg-gray-50 transition-colors flex gap-4 ${!notification.is_read ? 'bg-blue-50/50' : ''}`}
              >
                <div className="relative flex-shrink-0">
                  <Link to={`/profile/${notification.actor?.id}`}>
                    <div className="w-12 h-12 rounded-full bg-gray-200 overflow-hidden ring-2 ring-white">
                      {notification.actor?.avatar_url ? (
                        <img src={notification.actor.avatar_url} alt={notification.actor.username} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-500 font-bold">
                          {notification.actor?.username?.charAt(0).toUpperCase() || '?'}
                        </div>
                      )}
                    </div>
                  </Link>
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm border border-gray-100">
                    {notification.type === 'like' && <Heart className="w-3.5 h-3.5 text-red-500 fill-current" />}
                    {notification.type === 'comment' && <MessageCircle className="w-3.5 h-3.5 text-blue-500 fill-current" />}
                    {notification.type === 'follow' && <UserPlus className="w-3.5 h-3.5 text-green-500" />}
                  </div>
                </div>
                
                <div className="flex-1 min-w-0 pt-1">
                  <p className="text-gray-900 text-sm">
                    <Link to={`/profile/${notification.actor?.id}`} className="font-semibold hover:underline">
                      {notification.actor?.first_name} {notification.actor?.last_name}
                    </Link>{' '}
                    {notification.type === 'like' && 'liked your post'}
                    {notification.type === 'comment' && 'commented on your post'}
                    {notification.type === 'follow' && 'started following you'}
                  </p>
                  
                  {notification.post && (
                    <p className="text-gray-500 text-sm mt-1 truncate border-l-2 border-gray-200 pl-2">
                      {notification.post.content}
                    </p>
                  )}
                  
                  <p className="text-xs text-gray-400 mt-1.5">
                    {formatDistanceToNow(new Date(notification.created_at))} ago
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-center text-gray-500">
            <Bell className="w-12 h-12 mx-auto text-gray-300 mb-3" />
            <p>You don't have any notifications yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}
