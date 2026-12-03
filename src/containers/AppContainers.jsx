import React, { Component } from 'react'
import { Route, Switch, Redirect } from 'react-router-dom'
import { connect } from 'react-redux'
import { message } from 'antd'
import Login from './Login/Login'
import Register from './Register/Register'
import ForgetPassword from './ForgetPassword/ForgetPassword'
import MainView from './MainView'
import axios from 'axios'
import { actions as ApplicationActions } from '../modules/application'
import { actions as MessageActions } from '../modules/message'
import { actions as UserActions } from '../modules/user'
import { bindActionCreators } from 'redux'
import { withRouter } from 'react-router-dom'
import qs from 'qs'
import ErrorBoundary from '../components/ErrorBoundary/ErrorBoundary'
// window._host = qs.parse(location.search, { ignoreQueryPrefix: true }).host || "";
window._host = window.location.hostname.split('.')[0];
window._sales = qs.parse(location.search, { ignoreQueryPrefix: true }).fromID || "";
console.log("_host:", window._host, window._sales);

axios.defaults.baseURL = process.env.REACT_APP_ALIYUNHOST ? process.env.REACT_APP_ALIYUNHOST + ":8081" : "http://127.0.0.1:8081"
//axios.defaults.baseURL = "http://spc.shznxfxx.cn:8081"
axios.defaults.withCredentials = true

// iOS 微信 WKWebView 里，登录接口 Set-Cookie 之后紧接着发出的业务请求偶尔
// 读不到会话 Cookie，后端返回 401/501。这里统一延迟重试一次：Cookie 通常
// 几十毫秒后就同步完成；真正的会话失效重试仍会失败，照常走原有登出逻辑。
if (!axios.__authRetryInstalled) {
    axios.__authRetryInstalled = true
    axios.interceptors.response.use(
        response => response,
        error => {
            const config = error && error.config
            const status = error && error.response && error.response.status
            if (config && !config._authRetried && (status === 401 || status === 501)) {
                config._authRetried = true
                return new Promise(resolve => setTimeout(resolve, 500))
                    .then(() => axios(config))
            }
            return Promise.reject(error)
        }
    )
}

const forcedLogoutKey = 'courseAppForcedLogout'
class App extends Component {

    componentDidMount() {
        // companyInfo 原来只在 Login/Register 页请求。会话恢复后直接进内页时
        // 这两个页面不会挂载，导致 application.companyInfo 一直是 null，
        // 打开“个人信息”时 companyInfo[0] 会抛 Cannot read properties of null。
        // 这里在应用启动时统一取一次，重复请求由 takeLatest 覆盖，无副作用。
        this.props.actions.getCompanyInfo()
        const publicPaths = ['/login', '/register', '/forgetpassword']
        const isPublicPath = publicPaths.indexOf(this.props.location.pathname) !== -1
        if (!isPublicPath) {
            if (window.sessionStorage.getItem(forcedLogoutKey)) {
                // 之前因 401/501 被强制退出，不再重复确认会话，直接回登录页。
                this.props.history.replace('/login')
            } else {
                this.props.actions.confirmLogin()
            }
        }
    }

    componentWillReceiveProps = (nextProps) => {
        if (
          this.props.application.loggedIn === true &&
          nextProps.application.loggedIn === false &&
          nextProps.application.loginStatusCode === null
        ) {
            message.success('登出成功')
        }
        if (
          this.props.application.loggedIn === false &&
          nextProps.application.loggedIn === true &&
          nextProps.application.loginSource === 'credentials'
        ) {
            window.sessionStorage.removeItem(forcedLogoutKey)
            message.success('登录成功')
        }
        if (
          this.props.application.loggedIn === true &&
          this.props.application.loginStatusCode !== 401 &&
          nextProps.application.loginStatusCode === 401
        ) {
          window.sessionStorage.setItem(forcedLogoutKey, '401')
          message.error("登录已超时，自动退出。");
        }
        if (
          this.props.application.loggedIn === true &&
          this.props.application.loginStatusCode !== 501 &&
          nextProps.application.loginStatusCode === 501
        ) {
          window.sessionStorage.setItem(forcedLogoutKey, '501')
          message.error("已在其他设备登录，自动退出。");
        }
        if (this.props.application.loggedIn === false && nextProps.user.resetStatus !== null) {
            if (nextProps.user.resetStatus === 0) {
                message.success(nextProps.user.resetMessage)
                this.props.history.push('/login?username=' + qs.parse(this.props.location.search, { ignoreQueryPrefix: true }).username)
            } else {
                console.log('shibai')
                message.error(nextProps.user.resetMessage)
            }
            this.props.userActions.updateResetPassword({ status: null, msg: null })

        }
    }

    render() {
        const path = this.props.location && this.props.location.pathname
        const isPublicPath = ['/login', '/register', '/forgetpassword'].indexOf(path) !== -1
        const app = this.props.application
        // 会话确认未结束，或会话有效但用户信息还没取到时，不能重定向到登录页，
        // 否则 iOS 微信里一次慢请求就会造成“登录成功 → 跳回登录页”的循环。
        if (!isPublicPath && (!app.loginCheckComplete || (app.loggedIn && !app.userInfo && !app.auditor))) {
            return (
                <div style={{ textAlign: 'center', padding: 60, color: '#999' }}>
                    正在加载用户信息，请稍候…
                </div>
            )
        }
        return (
            <Switch>
                <Route key={"register"} exact path="/register" component={Register} />
                <Route key={"resetpassword"} exact path="/forgetpassword" component={ForgetPassword} />
                <Route key={"login"} exact path="/login" component={Login} />
                {app.loggedIn ? <ErrorBoundary><MainView /></ErrorBoundary> : <Redirect to={qs.parse(this.props.location.search, { ignoreQueryPrefix: true }).username && qs.parse(this.props.location.search, { ignoreQueryPrefix: true }).username !== undefined ?
                    '/login?username=' + qs.parse(this.props.location.search, { ignoreQueryPrefix: true }).username + '&fromID=' + qs.parse(this.props.location.search, { ignoreQueryPrefix: true }).fromID : '/login'
                } />}
            </Switch>
        )
    }
}

const mapStateToProps = state => ({
    application: state.application,
    message: state.message,
    user: state.user
})

const mapDispatchToProps = dispatch => ({
    actions: bindActionCreators(ApplicationActions, dispatch),
    messageActions: bindActionCreators(MessageActions, dispatch),
    userActions: bindActionCreators(UserActions, dispatch)
})
export default withRouter(connect(mapStateToProps, mapDispatchToProps)(App))
