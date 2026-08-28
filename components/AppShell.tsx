"use client";

import React, { useState } from "react";
import { useStage } from "./StageContext";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { stage, setStage } = useStage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userCollapsed, setUserCollapsed] = useState<boolean | null>(null);

  // Automatically reset collapsed state override on upload screen
  React.useEffect(() => {
    if (stage === "upload") {
      setUserCollapsed(null);
    }
  }, [stage]);

  // Collapse sidebar only on results stage unless overridden
  const isCollapsed = userCollapsed !== null ? userCollapsed : (stage === "results" || stage === "processing");

  // Navigation Items
  const navItems = [
    { name: "Home", icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
      </svg>
    )},
    { name: "My Classroom", icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
      </svg>
    )},
    { name: "Assignments", icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    )},
    { name: "Exams", active: true, icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    )},
    { name: "My Library", icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
      </svg>
    )},
  ];

  const handleBack = () => {
    if (stage === "results") {
      setStage("upload");
    } else if (stage === "processing") {
      setStage("upload");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F5F5F5] to-[#E9E5E5] flex text-dark-30 relative overflow-hidden font-sans">
      
      {/* Background Decorative Blur Blobs (Desktop) */}
      <div className="hidden md:block absolute top-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-[#4C4C4C]/15 blur-[150px] pointer-events-none z-0" />
      <div className="hidden md:block absolute bottom-[-10%] left-[20%] w-[500px] h-[500px] rounded-full bg-[#171717]/8 blur-[150px] pointer-events-none z-0" />

      {/* Desktop Sidebar Layout */}
      <aside
        className={`hidden md:flex flex-col justify-between bg-white rounded-3xl my-4 ml-4 transition-all duration-300 shadow-major border border-white/20 z-10 ${
          isCollapsed ? "w-16 px-2 py-6 items-center" : "w-[304px] p-6"
        }`}
      >
        <div className="flex flex-col w-full">
          {/* Logo Mark */}
          <div className={`flex items-center gap-3 ${isCollapsed ? "justify-center" : "px-2"}`}>
            <div className="w-10 h-10 rounded-xl bg-[#303030] flex items-center justify-center shadow-sm shrink-0">
              <span className="text-white font-black text-xl">V</span>
            </div>
            {!isCollapsed && (
              <div className="flex items-center w-full">
                <span className="font-bold text-xl tracking-tight text-[#303030]">
                  Veda<span className="font-semibold text-neutral-400">AI</span>
                </span>
                {/* Sidebar Collapse Layout Panel Icon */}
                <button 
                  onClick={() => setUserCollapsed(true)}
                  className="ml-auto text-neutral-400 hover:text-dark-30 p-1 rounded hover:bg-neutral-50 cursor-pointer"
                  title="Collapse Sidebar"
                >
                  <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                    <rect x="3" y="3" width="18" height="18" rx="2" stroke="currentColor" />
                    <line x1="9" y1="3" x2="9" y2="21" stroke="currentColor" />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* AI Toolkit Pill Button */}
          {!isCollapsed ? (
            <div className="mt-6 bg-[#303030] text-white rounded-full px-4.5 py-3 text-xs font-semibold flex items-center justify-center gap-2.5 border border-[#FF5623] hover:bg-black/90 shadow-md cursor-pointer">
              <svg className="w-4.5 h-4.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5 2a1 1 0 011 1v1h1a1 1 0 010 2H6v1a1 1 0 01-2 0V6H3a1 1 0 010-2h1V3a1 1 0 011-1zm0 10a1 1 0 011 1v1h1a1 1 0 110 2H6v1a1 1 0 11-2 0v-1H3a1 1 0 110-2h1v-1a1 1 0 011-1zM12 2a1 1 0 01.967.744L14.146 7.2 18.5 8.378a1 1 0 010 1.933l-4.354 1.177-1.177 4.354a1 1 0 01-1.933 0l-1.177-4.354L5.5 10.311a1 1 0 010-1.933l4.354-1.177 1.177-4.354A1 1 0 0112 2z" clipRule="evenodd" />
              </svg>
              AI Teacher's Toolkit
            </div>
          ) : (
            <div className="mt-6 w-10 h-10 rounded-full bg-[#303030] text-white flex items-center justify-center shrink-0 hover:bg-black/90 border border-[#FF5623] shadow-md cursor-pointer">
              <svg className="w-4.5 h-4.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5 2a1 1 0 011 1v1h1a1 1 0 010 2H6v1a1 1 0 01-2 0V6H3a1 1 0 010-2h1V3a1 1 0 011-1zm0 10a1 1 0 011 1v1h1a1 1 0 110 2H6v1a1 1 0 11-2 0v-1H3a1 1 0 110-2h1v-1a1 1 0 011-1zM12 2a1 1 0 01.967.744L14.146 7.2 18.5 8.378a1 1 0 010 1.933l-4.354 1.177-1.177 4.354a1 1 0 01-1.933 0l-1.177-4.354L5.5 10.311a1 1 0 010-1.933l4.354-1.177 1.177-4.354A1 1 0 0112 2z" clipRule="evenodd" />
              </svg>
            </div>
          )}

          {/* Nav Items */}
          <nav className="mt-8 space-y-1.5 w-full">
            {navItems.map((item) => (
              <button
                key={item.name}
                title={item.name}
                className={`w-full flex items-center gap-3.5 py-3 rounded-xl text-sm font-semibold transition-all ${
                  isCollapsed ? "justify-center px-0" : "px-4.5"
                } ${
                  item.active
                    ? "bg-[#F3F3F3] text-[#303030]"
                    : "text-[#8C8C8C] hover:bg-neutral-50 hover:text-dark-30"
                }`}
              >
                <div className={`shrink-0 ${item.active ? "text-[#303030]" : "text-[#8C8C8C]"}`}>
                  {item.icon}
                </div>
                {!isCollapsed && <span>{item.name}</span>}
              </button>
            ))}
          </nav>
        </div>

        {/* Bottom Section */}
        <div className="flex flex-col gap-4 w-full border-t border-neutral-100 pt-5">
          {/* Settings */}
          <button
            title="Settings"
            className={`w-full flex items-center gap-3.5 py-3 rounded-xl text-sm font-semibold text-[#8C8C8C] hover:bg-neutral-50 hover:text-dark-30 transition-all ${
              isCollapsed ? "justify-center px-0" : "px-4.5"
            }`}
          >
            <div className="text-[#8C8C8C]">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            {!isCollapsed && <span>Settings</span>}
          </button>

          {/* School Badge Block */}
          {!isCollapsed ? (
            <div className="bg-[#F6F6F6] rounded-2xl p-3 flex items-center gap-3 border border-neutral-100/50">
              <div className="w-10 h-10 rounded-xl bg-white border border-neutral-200 flex items-center justify-center shrink-0 shadow-sm overflow-hidden p-0.5">
                <svg className="w-full h-full text-green-700" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="3" strokeDasharray="3 3"/>
                  <circle cx="50" cy="50" r="34" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M50 22C42 22 36 28 36 36C36 48 50 68 50 68C50 68 64 48 64 36C64 28 58 22 50 22Z" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="2"/>
                  <circle cx="50" cy="36" r="4" fill="currentColor"/>
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-dark-30 truncate">Delhi Public School</p>
                <p className="text-[10px] font-semibold text-neutral-400 mt-0.5">Bokaro Steel City</p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 w-full shrink-0">
              <div className="w-10 h-10 rounded-xl bg-white border border-neutral-200 flex items-center justify-center shrink-0 shadow-sm overflow-hidden p-0.5 cursor-pointer">
                <svg className="w-full h-full text-green-700" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="50" cy="50" r="42" stroke="currentColor" strokeWidth="3" strokeDasharray="3 3"/>
                  <circle cx="50" cy="50" r="34" stroke="currentColor" strokeWidth="1.5"/>
                  <path d="M50 22C42 22 36 28 36 36C36 48 50 68 50 68C50 68 64 48 64 36C64 28 58 22 50 22Z" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="2"/>
                  <circle cx="50" cy="36" r="4" fill="currentColor"/>
                </svg>
              </div>
              {/* Expand sidebar chevron >> */}
              <button 
                onClick={() => setUserCollapsed(false)}
                className="w-8 h-8 rounded-full hover:bg-neutral-50 flex items-center justify-center text-neutral-400 hover:text-dark-30 mt-1 shrink-0 cursor-pointer"
                title="Expand Sidebar"
              >
                <svg className="w-4.5 h-4.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 h-screen relative z-10">
        
        {/* Floating Translucent Header Bar (Desktop) */}
        <header className="hidden md:flex h-16 px-6 mx-6 mt-4 bg-white/75 backdrop-blur-md rounded-2xl border border-white/40 items-center justify-between shadow-sm shrink-0">
          <div className="flex items-center gap-4">
            {stage !== "upload" ? (
              <button
                onClick={handleBack}
                className="text-neutral-500 hover:text-dark-30 transition-all cursor-pointer mr-1 flex items-center justify-center"
              >
                <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </button>
            ) : null}
            <nav className="flex items-center text-sm font-semibold text-[#8C8C8C] gap-2.5">
              <svg className="w-4.5 h-4.5 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              <span>Exams</span>
            </nav>
          </div>

          <div className="flex items-center gap-4">
            {/* Help Button */}
            <button className="w-9 h-9 rounded-xl text-neutral-500 hover:bg-neutral-50 flex items-center justify-center border border-neutral-100/50 cursor-pointer">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </button>
            {/* Bell Button */}
            <button className="w-9 h-9 rounded-xl text-neutral-500 hover:bg-neutral-50 flex items-center justify-center border border-neutral-100/50 relative cursor-pointer">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-brand-orange animate-ping" />
            </button>
            {/* Sparkle Button */}
            <button className="w-9 h-9 rounded-xl text-brand-orange bg-[#FF5623]/10 hover:bg-[#FF5623]/15 flex items-center justify-center border border-[#FF5623]/10 cursor-pointer">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5 2a1 1 0 011 1v1h1a1 1 0 010 2H6v1a1 1 0 01-2 0V6H3a1 1 0 010-2h1V3a1 1 0 011-1zm0 10a1 1 0 011 1v1h1a1 1 0 110 2H6v1a1 1 0 11-2 0v-1H3a1 1 0 110-2h1v-1a1 1 0 011-1zM12 2a1 1 0 01.967.744L14.146 7.2 18.5 8.378a1 1 0 010 1.933l-4.354 1.177-1.177 4.354a1 1 0 01-1.933 0l-1.177-4.354L5.5 10.311a1 1 0 010-1.933l4.354-1.177 1.177-4.354A1 1 0 0112 2z" clipRule="evenodd" />
              </svg>
            </button>

            {/* Profile */}
            <div className="h-6 w-px bg-neutral-200 mx-1" />
            <div className="flex items-center gap-2.5">
              <div className="w-8.5 h-8.5 rounded-full bg-[#FF5623]/15 border border-[#FF5623]/25 overflow-hidden flex items-center justify-center">
                <span className="text-brand-orange font-bold text-xs">MR</span>
              </div>
              <div className="flex flex-col text-left shrink-0">
                <span className="text-xs font-bold text-dark-30 leading-none">Madhur Rastogi</span>
                <span className="text-[10px] text-neutral-400 font-medium mt-0.5">Faculty Admin</span>
              </div>
              <svg className="w-3.5 h-3.5 text-neutral-400 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </header>

        {/* Mobile Chrome Layout (<md) */}
        <header className="flex md:hidden h-15 bg-white/80 backdrop-blur-md border-b border-neutral-200/50 items-center justify-between px-4 shrink-0 relative z-20">
          <div className="flex items-center gap-3">
            {stage !== "upload" ? (
              <button
                onClick={handleBack}
                className="w-8 h-8 rounded-full border border-neutral-200 flex items-center justify-center text-neutral-500"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            ) : (
              <div className="w-8 h-8 rounded-full bg-dark-30 flex items-center justify-center">
                <span className="text-white font-bold text-sm">V</span>
              </div>
            )}
            <span className="font-bold text-sm tracking-tight text-dark-30">
              Veda<span className="text-brand-orange">AI</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Bell */}
            <button className="text-neutral-500 relative">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
              </svg>
              <span className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full bg-brand-orange" />
            </button>
            {/* Avatar */}
            <div className="w-7 h-7 rounded-full bg-[#FF5623]/10 overflow-hidden flex items-center justify-center border border-brand-orange/20 text-brand-orange font-bold text-[10px]">
              DJ
            </div>
            {/* Menu */}
            <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="text-[#303030]">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
              </svg>
            </button>
          </div>
        </header>

        {/* Mobile Navigation Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="absolute top-15 left-0 right-0 bg-white border-b border-neutral-200 shadow-lg flex flex-col py-3 px-4 gap-2 z-50 md:hidden">
            <p className="text-xs font-bold text-neutral-400 px-2 uppercase tracking-wide">Menu</p>
            {navItems.map((item) => (
              <button
                key={item.name}
                onClick={() => {
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  item.active ? "bg-dark-30 text-white" : "text-neutral-600 hover:bg-neutral-50"
                }`}
              >
                {item.icon}
                <span>{item.name}</span>
              </button>
            ))}
            <div className="h-px bg-neutral-100 my-1" />
            <button className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-neutral-600">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
              </svg>
              <span>Settings</span>
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-auto p-4 md:p-6 z-10 flex flex-col relative min-h-0">
          {children}
        </main>
      </div>
    </div>
  );
}
