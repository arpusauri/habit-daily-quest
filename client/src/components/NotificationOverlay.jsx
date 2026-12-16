const NotificationOverlay = ({ notifications }) => {
  return (
    <div className="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 sm:right-6 max-w-[calc(100vw-1.5rem)] z-50 space-y-2 pointer-events-none">
      {notifications.map((notification) => (
        <div
          key={notification.id}
          className={`
            px-4 py-2 rounded text-white text-sm font-semibold
            pointer-events-auto
            animate-slideIn
            ${
              notification.type === "success"
                ? "bg-green-500"
                : notification.type === "warning"
                  ? "bg-yellow-500"
                  : notification.type === "levelup"
                    ? "bg-purple-500"
                    : "bg-blue-500"
            }
          `}
        >
          {notification.type === "levelup" ? (
            <div className="text-center">
              <div className="font-bold text-base">{notification.title}</div>
              <div className="text-xs opacity-90">{notification.message}</div>
            </div>
          ) : (
            <div>{notification.message}</div>
          )}
        </div>
      ))}

      <style>{`
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateX(400px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
        
        .animate-slideIn {
          animation: slideIn 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default NotificationOverlay;
