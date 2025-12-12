
import { User, WithdrawalRequest, SupportTicket, ChatMessage } from '../types';

const STORAGE_KEYS = {
  USERS: 'tropical_users',
  SESSION: 'tropical_session',
  WITHDRAWALS: 'tropical_withdrawals',
  SUPPORT: 'tropical_support',
  BANNED_IPS: 'tropical_banned_ips'
};

// Initial Admin Account
const DEFAULT_ADMIN: User = {
  id: 'admin-001',
  username: ']>WN@3XUz£#9c{xxN\\jEi$1,:2cZt?y2I.Eu49>3\'XZS71WBE3', 
  password: '2{&$yj3ZYj}nEenhS|$8V£6mvqkp$fD?X=8mFtB?^o_0N^)lZ%',
  avatar: 'https://picsum.photos/200/200?grayscale',
  balance: 99999,
  isAdmin: true,
  createdAt: Date.now(),
  totalWithdrawals: 0,
  lastUsernameChange: 0,
  ip: '192.168.1.1'
};

const generateMockIP = () => {
  return `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;
};

export const StorageService = {
  getUsers: (): User[] => {
    const data = localStorage.getItem(STORAGE_KEYS.USERS);
    const users = data ? JSON.parse(data) : [];
    if (!users.find((u: User) => u.username === DEFAULT_ADMIN.username)) {
      users.push(DEFAULT_ADMIN);
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    }
    return users;
  },

  saveUser: (user: User) => {
    const users = StorageService.getUsers();
    const index = users.findIndex(u => u.id === user.id);
    if (index >= 0) {
      users[index] = user;
    } else {
      users.push(user);
    }
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    
    // Update session if it's the current user
    const session = StorageService.getSession();
    if (session && session.id === user.id) {
      // Don't overwrite session if we are admin editing another user, unless it's self
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
    }
  },

  // Only used for Admin actions to avoid overwriting current session accidentally
  adminUpdateUser: (user: User) => {
    const users = StorageService.getUsers();
    const index = users.findIndex(u => u.id === user.id);
    if (index >= 0) {
      users[index] = user;
      localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
      
      // If the admin modified their OWN account, update session
      const session = StorageService.getSession();
      if (session && session.id === user.id) {
        localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      }
    }
  },

  getBannedIps: (): string[] => {
    const data = localStorage.getItem(STORAGE_KEYS.BANNED_IPS);
    return data ? JSON.parse(data) : [];
  },

  banIp: (ip: string) => {
    const ips = StorageService.getBannedIps();
    if (!ips.includes(ip)) {
      ips.push(ip);
      localStorage.setItem(STORAGE_KEYS.BANNED_IPS, JSON.stringify(ips));
    }
    // Update all users with this IP to banned status
    const users = StorageService.getUsers();
    const updatedUsers = users.map(u => {
      if (u.ip === ip && !u.isAdmin) {
        return { ...u, isBanned: true, banReason: 'Banido por infração das regras.' };
      }
      return u;
    });
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updatedUsers));
  },

  unbanIp: (ip: string) => {
    const ips = StorageService.getBannedIps().filter(i => i !== ip);
    localStorage.setItem(STORAGE_KEYS.BANNED_IPS, JSON.stringify(ips));
    
    const users = StorageService.getUsers();
    const updatedUsers = users.map(u => {
      if (u.ip === ip) {
        return { ...u, isBanned: false, banReason: undefined };
      }
      return u;
    });
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(updatedUsers));
  },

  register: (username: string, password: string, avatar: string): { success: boolean, message: string, user?: User } => {
    const users = StorageService.getUsers();
    
    // Check IP Ban
    // NOTE: In a real app, IP comes from headers. Here we mock it.
    // If we were simulating re-registering from same browser, we could store IP in LS separately.
    // For this demo, we generate a random IP per registration to allow testing multiple users.
    const mockIp = generateMockIP(); 

    if (users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
      return { success: false, message: 'Nome de usuário já está em uso.' };
    }

    const newUser: User = {
      id: Date.now().toString(),
      username,
      password,
      avatar: avatar || `https://picsum.photos/seed/${username}/200/200`,
      balance: 0,
      isAdmin: false,
      createdAt: Date.now(),
      totalWithdrawals: 0,
      lastUsernameChange: 0,
      ip: mockIp,
      isBanned: false
    };

    StorageService.saveUser(newUser);
    return { success: true, message: 'Conta criada!', user: newUser };
  },

  login: (username: string, password: string): { success: boolean, user?: User, message?: string } => {
    const users = StorageService.getUsers();
    const user = users.find(u => u.username === username && u.password === password);
    
    if (user) {
      if (user.isBanned) {
        return { success: false, message: 'Esta conta foi banida permanentemente.' };
      }
      localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(user));
      return { success: true, user };
    }
    return { success: false, message: 'Credenciais inválidas.' };
  },

  updateProfile: (userId: string, updates: Partial<User>): { success: boolean, message: string, user?: User } => {
    const users = StorageService.getUsers();
    const currentUserIndex = users.findIndex(u => u.id === userId);
    
    if (currentUserIndex === -1) return { success: false, message: "Usuário não encontrado" };
    
    const currentUser = users[currentUserIndex];

    if (updates.username && updates.username !== currentUser.username) {
       const exists = users.find(u => u.username.toLowerCase() === updates.username?.toLowerCase() && u.id !== userId);
       if (exists) {
         return { success: false, message: "Nome de usuário já está em uso." };
       }

       const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
       const lastChange = currentUser.lastUsernameChange || 0;
       if (Date.now() - lastChange < SEVEN_DAYS_MS) {
         const daysLeft = Math.ceil((SEVEN_DAYS_MS - (Date.now() - lastChange)) / (24 * 60 * 60 * 1000));
         return { success: false, message: `Você poderá mudar seu nome novamente em ${daysLeft} dias.` };
       }
       
       updates.lastUsernameChange = Date.now();
    }

    const updatedUser = { ...currentUser, ...updates };
    users[currentUserIndex] = updatedUser;
    
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(users));
    localStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(updatedUser));
    
    return { success: true, message: "Perfil atualizado com sucesso!", user: updatedUser };
  },

  logout: () => {
    localStorage.removeItem(STORAGE_KEYS.SESSION);
  },

  getSession: (): User | null => {
    const data = localStorage.getItem(STORAGE_KEYS.SESSION);
    const session = data ? JSON.parse(data) : null;
    
    // Check if user was banned while logged in
    if (session) {
      const users = StorageService.getUsers();
      const freshUser = users.find(u => u.id === session.id);
      if (freshUser && freshUser.isBanned) {
        StorageService.logout();
        return null;
      }
      return freshUser || session;
    }
    return null;
  },

  getWithdrawals: (): WithdrawalRequest[] => {
    const data = localStorage.getItem(STORAGE_KEYS.WITHDRAWALS);
    return data ? JSON.parse(data) : [];
  },

  requestWithdrawal: (userId: string, username: string, robloxNick: string, gamepassLink: string, amount: number) => {
    const reqs = StorageService.getWithdrawals();
    const newReq: WithdrawalRequest = {
      id: Date.now().toString(),
      userId,
      username,
      robloxNick,
      gamepassLink,
      amount,
      status: 'pending',
      timestamp: Date.now()
    };
    reqs.unshift(newReq);
    localStorage.setItem(STORAGE_KEYS.WITHDRAWALS, JSON.stringify(reqs));

    const users = StorageService.getUsers();
    const user = users.find(u => u.id === userId);
    if (user) {
      user.balance -= amount;
      user.totalWithdrawals += amount;
      // We use the direct save to users array to avoid session conflicts if admin calls this (though this is user action)
      StorageService.saveUser(user);
    }
  },

  processWithdrawal: (reqId: string, status: 'approved' | 'rejected') => {
    const reqs = StorageService.getWithdrawals();
    const reqIndex = reqs.findIndex(r => r.id === reqId);
    if (reqIndex >= 0) {
      reqs[reqIndex].status = status;
      localStorage.setItem(STORAGE_KEYS.WITHDRAWALS, JSON.stringify(reqs));

      if (status === 'rejected') {
        const users = StorageService.getUsers();
        const user = users.find(u => u.id === reqs[reqIndex].userId);
        if (user) {
          user.balance += reqs[reqIndex].amount;
          user.totalWithdrawals -= reqs[reqIndex].amount;
          StorageService.adminUpdateUser(user);
        }
      }
    }
  },

  // Support System
  getTickets: (): SupportTicket[] => {
    const data = localStorage.getItem(STORAGE_KEYS.SUPPORT);
    return data ? JSON.parse(data) : [];
  },

  getTicketByUser: (userId: string): SupportTicket | undefined => {
    const tickets = StorageService.getTickets();
    return tickets.find(t => t.userId === userId && t.status === 'open');
  },

  createTicket: (user: User, initialMessage: string, mediaUrl?: string, mediaType?: 'image' | 'video'): SupportTicket => {
    const tickets = StorageService.getTickets();
    const existing = tickets.find(t => t.userId === user.id && t.status === 'open');
    
    if (existing) {
       StorageService.addMessageToTicket(existing.id, 'user', initialMessage, mediaType, mediaUrl);
       return existing;
    }

    const newTicket: SupportTicket = {
      id: Date.now().toString(),
      userId: user.id,
      username: user.username,
      userAvatar: user.avatar,
      messages: [{
        sender: 'user',
        content: initialMessage,
        type: mediaType || 'text',
        mediaUrl: mediaUrl,
        timestamp: Date.now()
      }],
      status: 'open',
      lastActivity: Date.now()
    };
    
    // Auto-reply system
    setTimeout(() => {
        StorageService.addMessageToTicket(newTicket.id, 'admin', 'Olá! Um administrador entrará em contato em breve. Aguarde.', 'text');
    }, 1000);

    tickets.unshift(newTicket);
    localStorage.setItem(STORAGE_KEYS.SUPPORT, JSON.stringify(tickets));
    return newTicket;
  },

  addMessageToTicket: (ticketId: string, sender: 'user' | 'admin', content: string, type: 'text'|'image'|'video' = 'text', mediaUrl?: string) => {
    const tickets = StorageService.getTickets();
    const ticket = tickets.find(t => t.id === ticketId);
    if (ticket) {
      ticket.messages.push({
        sender,
        content,
        type,
        mediaUrl,
        timestamp: Date.now()
      });
      ticket.lastActivity = Date.now();
      localStorage.setItem(STORAGE_KEYS.SUPPORT, JSON.stringify(tickets));
    }
  },

  closeTicket: (ticketId: string) => {
    const tickets = StorageService.getTickets();
    const ticket = tickets.find(t => t.id === ticketId);
    if (ticket) {
      ticket.status = 'closed';
      localStorage.setItem(STORAGE_KEYS.SUPPORT, JSON.stringify(tickets));
    }
  }
};
