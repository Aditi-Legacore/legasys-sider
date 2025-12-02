'use client';

import { useState, useEffect, useRef } from 'react';
import { sendMessage } from '@/lib/groq';

export default function Home() {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    // Listen for messages from background script
    useEffect(() => {
        const handleMessage = (request) => {
            if (request.action === 'processText') {
                const { text, actionType } = request;

                let prompt = '';
                if (actionType === 'explain') {
                    prompt = `Please explain the following text in detail:\n\n${text}`;
                } else if (actionType === 'expand') {
                    prompt = `Please expand on the following text with more details and context:\n\n${text}`;
                } else if (actionType === 'ask') {
                    prompt = text;
                }

                setInput(prompt);

                // Auto-send for explain and expand
                if (actionType === 'explain' || actionType === 'expand') {
                    handleSend(prompt);
                }
            }
        };

        if (typeof chrome !== 'undefined' && chrome.runtime) {
            chrome.runtime.onMessage.addListener(handleMessage);
            return () => {
                chrome.runtime.onMessage.removeListener(handleMessage);
            };
        }
    }, []);

    const handleSend = async (messageText = input) => {
        if (!messageText.trim() || isLoading) return;

        const userMessage = { role: 'user', content: messageText };
        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);

        try {
            const response = await sendMessage(messageText, messages);
            const assistantMessage = { role: 'assistant', content: response };
            setMessages(prev => [...prev, assistantMessage]);
        } catch (error) {
            console.error('Error:', error);
            const errorMessage = {
                role: 'assistant',
                content: '❌ Sorry, I encountered an error. Please try again.'
            };
            setMessages(prev => [...prev, errorMessage]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex flex-col h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
            {/* Header */}
            <div className="glass border-b border-white/10 p-4">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="white" />
                        </svg>
                    </div>
                    <div>
                        <h1 className="text-lg font-bold gradient-text">Sider AI Assistant</h1>
                        <p className="text-xs text-slate-400">Powered by Groq AI</p>
                    </div>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-center px-4">
                        <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-purple-600/20 flex items-center justify-center mb-4">
                            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M12 4L16 8H14V12H16L12 16L8 12H10V8H8L12 4Z" fill="url(#grad)" />
                                <defs>
                                    <linearGradient id="grad" x1="8" y1="4" x2="16" y2="16">
                                        <stop offset="0%" stopColor="#6366f1" />
                                        <stop offset="100%" stopColor="#8b5cf6" />
                                    </linearGradient>
                                </defs>
                            </svg>
                        </div>
                        <h2 className="text-xl font-bold text-white mb-2">Welcome to Sider AI</h2>
                        <p className="text-slate-400 text-sm max-w-md">
                            Select any text on a webpage and click <strong>Explain</strong>, <strong>Expand</strong>, or <strong>Ask AI</strong> to get started.
                            You can also type your questions below.
                        </p>
                    </div>
                )}

                {messages.map((msg, idx) => (
                    <div
                        key={idx}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-fade-in`}
                    >
                        <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 ${msg.role === 'user'
                                    ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white'
                                    : 'glass text-slate-100'
                                }`}
                        >
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        </div>
                    </div>
                ))}

                {isLoading && (
                    <div className="flex justify-start animate-fade-in">
                        <div className="glass rounded-2xl px-4 py-3">
                            <div className="flex gap-2">
                                <div className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse-slow"></div>
                                <div className="w-2 h-2 bg-purple-500 rounded-full animate-pulse-slow" style={{ animationDelay: '0.2s' }}></div>
                                <div className="w-2 h-2 bg-pink-500 rounded-full animate-pulse-slow" style={{ animationDelay: '0.4s' }}></div>
                            </div>
                        </div>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="glass border-t border-white/10 p-4">
                <div className="flex gap-2">
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Ask me anything..."
                        className="flex-1 bg-slate-800/50 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                        rows="2"
                        disabled={isLoading}
                    />
                    <button
                        onClick={() => handleSend()}
                        disabled={!input.trim() || isLoading}
                        className="px-6 py-3 bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-xl font-medium hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 hover:shadow-lg hover:shadow-indigo-500/50"
                    >
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M2 3l16 7-16 7V3zm2 11.5V12l8-2-8-2V5.5L15.5 10 4 14.5z" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
}
