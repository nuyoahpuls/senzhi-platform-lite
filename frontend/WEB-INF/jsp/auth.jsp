<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#1f5c45">
    <title>
      <c:choose>
        <c:when test="${mode == 'register'}">注册账号</c:when>
        <c:when test="${mode == 'reset'}">找回密码</c:when>
        <c:otherwise>登录</c:otherwise>
      </c:choose>
      · 森知
    </title>
    <link rel="stylesheet" href="/css/main.css">
  </head>
  <body>
    <a class="skip" href="#content">跳到正文</a>
    <div id="shell">
      <div id="pageframe" data-layout="public">
        <header id="mast">
          <div class="mast-inner">
            <a class="portal-brand" href="/#home" aria-label="森知平台首页">
              <span class="mark">
                <svg aria-hidden="true" class="icon" viewBox="0 0 24 24">
                  <path d="M20 3C10 2 3 6 3 13a7 7 0 0 0 7 7c7 0 11-8 10-17ZM4 20l12-12"/>
                </svg>
              </span>
              <span>
                <strong>森知</strong>
                <small>野生动植物识别与知识服务平台</small>
              </span>
            </a>
            <nav class="globalnav" aria-label="平台导航">
              <div>
                <a href="/#home">首页</a>
                <a href="/#identify/image">识图</a>
                <a href="/#identify/audio">知音</a>
                <a href="/#atlas">知识图鉴</a>
                <a href="/#chat">知道问答</a>
                <a href="/community">社区交流</a>
                <a href="/#list/question">专家问答</a>
                <a href="/#fieldmap">野外作业</a>
              </div>
            </nav>
            <div class="account">
              <a class="btn" href="/auth/login">登录</a>
              <a class="primary" href="/auth/register">注册</a>
            </div>
          </div>
        </header>

        <div class="portalframe">
          <aside id="rail" hidden></aside>
          <div class="stage">
            <main tabindex="-1" id="content" class="inside">
              <div class="auth-page" data-auth-page="${mode}">
                <div class="auth-card">
                  <figure class="auth-visual" data-visual>
                    <c:if test="${not empty featuredAssetId}">
                      <img class="ready" src="/api/file/${featuredAssetId}" alt="<c:out value='${featuredTitle}'/>">
                    </c:if>
                    <figcaption>
                      <c:if test="${not empty featuredId}">
                        <a href="/#item/${featuredId}"><c:out value="${featuredTitle}"/></a>
                        <em><c:out value="${featuredLatin}"/></em>
                        <c:if test="${not empty featuredCredit}">
                          <small><c:out value="${featuredCredit}"/></small>
                        </c:if>
                      </c:if>
                    </figcaption>
                  </figure>

                  <section class="auth-main">
                    <c:choose>
                      <c:when test="${not empty recoveryCode}">
                        <section data-recovery>
                          <header class="auth-heading">
                            <h1>注册成功</h1>
                            <p>请保存下面的恢复码，找回密码时需要用到，它只显示这一次。</p>
                          </header>
                          <div class="recovery">
                            <code><span id="recovery-code"><c:out value="${recoveryCode}"/></span><button type="button" id="copy-btn">复制</button></code>
                          </div>
                          <a class="primary" href="/auth/login<c:if test='${not empty next}'>?next=<c:out value='${next}'/></c:if>">去登录</a>
                        </section>
                      </c:when>
                      <c:otherwise>
                        <header class="auth-heading">
                          <c:choose>
                            <c:when test="${mode == 'register'}">
                              <h1>注册账号</h1>
                              <p>注册后可保存识别、观察、收藏与提问记录</p>
                            </c:when>
                            <c:when test="${mode == 'reset'}">
                              <h1>找回密码</h1>
                              <p>使用注册时保存的恢复码设置新密码</p>
                            </c:when>
                            <c:otherwise>
                              <h1>登录</h1>
                              <p>使用森知账号继续</p>
                            </c:otherwise>
                          </c:choose>
                        </header>

                        <c:if test="${not empty notice}">
                          <p role="status" style="margin-top:12px;color:var(--brand)"><c:out value="${notice}"/></p>
                        </c:if>

                        <form class="auth-form" action="/auth/${mode}" method="post" novalidate>
                          <input type="hidden" name="next" value="<c:out value='${next}'/>">
                          <div class="field">
                            <span><label for="auth-login">账号</label></span>
                            <input id="auth-login" name="login" type="text" autocomplete="username" required autocapitalize="off" spellcheck="false" value="<c:out value='${formLogin}'/>">
                          </div>

                          <c:if test="${mode == 'register'}">
                            <div class="field">
                              <span><label for="auth-name">姓名</label></span>
                              <input id="auth-name" name="name" type="text" autocomplete="name" required value="<c:out value='${formName}'/>">
                            </div>
                            <div class="field">
                              <span><label for="auth-email">邮箱</label> <small>选填</small></span>
                              <input id="auth-email" name="email" type="email" autocomplete="email" value="<c:out value='${formEmail}'/>">
                            </div>
                          </c:if>

                          <c:if test="${mode == 'reset'}">
                            <div class="field">
                              <span><label for="auth-recovery">恢复码</label></span>
                              <input id="auth-recovery" name="recovery" type="text" autocomplete="off" required value="<c:out value='${formRecovery}'/>">
                            </div>
                          </c:if>

                          <div class="field">
                            <span>
                              <label for="auth-password">
                                <c:choose>
                                  <c:when test="${mode == 'reset'}">新密码</c:when>
                                  <c:otherwise>密码</c:otherwise>
                                </c:choose>
                              </label>
                              <c:if test="${mode == 'login'}">
                                <a href="/auth/reset<c:if test='${not empty next}'>?next=<c:out value='${next}'/></c:if>">忘记密码？</a>
                              </c:if>
                            </span>
                            <div class="password-field">
                              <input id="auth-password" name="password" type="password" autocomplete="${mode == 'login' ? 'current-password' : 'new-password'}" required placeholder="${mode == 'login' ? '' : '至少 8 位'}">
                              <button type="button" data-reveal aria-label="显示密码" aria-pressed="false">
                                <svg aria-hidden="true" class="icon" viewBox="0 0 24 24">
                                  <path data-eye d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0"></path>
                                  <path data-eye-slash d="M3 3l18 18" visibility="hidden"></path>
                                </svg>
                              </button>
                            </div>
                          </div>

                          <c:if test="${not empty error}">
                            <p class="form-error" role="alert"><c:out value="${error}"/></p>
                          </c:if>

                          <button class="primary auth-submit" type="submit">
                            <c:choose>
                              <c:when test="${mode == 'register'}">注册</c:when>
                              <c:when test="${mode == 'reset'}">重置密码</c:when>
                              <c:otherwise>登录</c:otherwise>
                            </c:choose>
                          </button>
                        </form>

                        <p class="auth-switch">
                          <c:choose>
                            <c:when test="${mode == 'register'}">
                              已有账号？<a href="/auth/login<c:if test='${not empty next}'>?next=<c:out value='${next}'/></c:if>">登录</a>
                            </c:when>
                            <c:when test="${mode == 'reset'}">
                              <a href="/auth/login<c:if test='${not empty next}'>?next=<c:out value='${next}'/></c:if>">返回登录</a>
                            </c:when>
                            <c:otherwise>
                              还没有账号？<a href="/auth/register<c:if test='${not empty next}'>?next=<c:out value='${next}'/></c:if>">注册</a>
                            </c:otherwise>
                          </c:choose>
                        </p>
                      </c:otherwise>
                    </c:choose>
                  </section>
                </div>
              </div>
            </main>
          </div>
        </div>
      </div>

      <nav id="mobilelinks" class="bottomnav" aria-label="移动导航">
        <a href="/#home"><svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M3 10 12 3l9 7v10h-6v-6H9v6H3z"/></svg>首页</a>
        <a href="/#atlas"><svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M3 4q5-1 9 2 4-3 9-2v14q-5-1-9 2-4-3-9-2z M12 6v14"/></svg>图鉴</a>
        <a href="/#fieldmap"><svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M2 5l7-3 6 3 7-3v16l-7 3-6-3-7 3z M9 2v16m6-13v16"/></svg>野外</a>
        <a href="/#workspace"><svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21q0-8 8-8t8 8"/></svg>我的</a>
      </nav>
    </div>

    <script>
      const reveal = document.querySelector("[data-reveal]");
      const pwd = document.getElementById("auth-password");
      if (reveal && pwd) {
        reveal.onclick = () => {
          const show = pwd.type === "password";
          pwd.type = show ? "text" : "password";
          reveal.setAttribute("aria-pressed", String(show));
          reveal.querySelector("[data-eye-slash]").setAttribute("visibility", show ? "visible" : "hidden");
        };
      }
      const copyBtn = document.getElementById("copy-btn");
      if (copyBtn) {
        copyBtn.onclick = async () => {
          await navigator.clipboard.writeText(document.getElementById("recovery-code").textContent);
          copyBtn.textContent = "已复制";
        };
      }
    </script>
  </body>
</html>
