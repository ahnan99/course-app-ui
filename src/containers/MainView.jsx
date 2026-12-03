import React, { Component } from 'react'
import { Layout, Menu, message } from 'antd'
import { Route, Switch, Redirect, withRouter } from 'react-router-dom'
import {
    AuditOutlined,
    QuestionCircleOutlined,
    InfoCircleOutlined,
    UserOutlined,
    LogoutOutlined,
    MailOutlined,
    AppstoreOutlined,
    ScheduleOutlined
} from '@ant-design/icons';
import { actions as ApplicationActions } from '../modules/application'
import { connect } from 'react-redux'
import { bindActionCreators } from 'redux'
import 'antd/dist/antd.css'
import routes from '../routes'
import './MainView.css'

const { Content, Footer, Sider } = Layout
class MainView extends Component {
    get routes() {
        // 会话恢复后如果地址栏停在 / 或其它未注册路径，原来没有任何 Route 命中，
        // 内容区就是一片空白。这里用 Switch + 兜底重定向到 /homepage，
        // 保证登录后一定能看到页面，而不是白屏。
        return (
            <Switch>
                {routes.map(route => (
                    <Route key={route.pathKey} exact {...route} />
                ))}
                <Redirect to="/homepage" />
            </Switch>
        )
    }

    state = {
        collapsed: true,
    }

    onClick = e => {
        this.setState({ collapsed: true })
        switch (e.key) {
            case "1":
                this.props.history.push("/homepage")
                break
            case "2":
                this.props.history.push("/courseselect")
                break
            case "3":
                this.props.history.push("/certpage")
                break
            case "4":
                this.props.history.push("/userinfo")
                break
            case "5":
                this.props.history.push("/feedbackpage")
                break
            case "6":
                this.props.history.push("/messagepage")
                break
            case "9":
                this.props.history.push("/invoicepage");
                break;
            case "10":
                this.props.history.push("/agreementpage");
                break;
            case "7":
                this.props.history.push("/helppage")
                break
            case "8":
                this.props.actions.requestLogout()
                break
            default:
                this.props.history.push("/homepage")
        }
    }

    componentWillReceiveProps = (nextProps) => {
        // 会话确认未结束时不跳转；iOS 微信里 knock_door 慢返回会短暂把 loggedIn 置空。
        const currentPath = this.props.location && this.props.location.pathname
        if (nextProps.application.loginCheckComplete &&
            nextProps.application.loggedIn == false &&
            currentPath !== "/login") {
            this.props.history.push("/login")
        }
    }

    setCollapse = () => {
        this.setState({ collapsed: !this.state.collapsed })
    }

    setCollapseContent = () => {
        this.setState({ collapsed: true })
    }

    render() {
        return (
            <Layout>
                <Sider
                    breakpoint="xxl"
                    collapsedWidth="0"
                    style={{ height: "100vh", position: "fixed", zIndex: 99 }}
                    collapsed={this.state.collapsed}
                    onClick={this.setCollapse}
                >
                    <div className="logo">
                        <b style={{ color: 'white' }}>{this.props.application.userInfo ? this.props.application.userInfo.name : null}</b>
                    </div>
                    <Menu onClick={this.onClick} theme="dark" mode="inline">
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="1" icon={<AppstoreOutlined />} title={""}>
                            我的课程
                        </Menu.Item> : null}
                        {this.props.application.userInfo && this.props.application.userInfo.host_kindID === 0 ? <Menu.Item key="2" icon={<ScheduleOutlined />} title={""}>
                            我要选课
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="3" icon={<AuditOutlined />} title={""}>
                            我的证书
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="9" icon={<ScheduleOutlined />} title={""}>
                            我的发票
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="10" icon={<ScheduleOutlined />} title={""}>
                            我的协议
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="4" icon={<UserOutlined />} title={""}>
                            个人信息
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="5" icon={<InfoCircleOutlined />} title={""}>
                            反馈
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="6" icon={<MailOutlined />} title={""}>
                            消息
                        </Menu.Item> : null}
                        {this.props.application.userInfo && !this.props.application.auditor ? <Menu.Item key="7" icon={<QuestionCircleOutlined />} title={""}>
                            帮助
                        </Menu.Item> : null}
                        <Menu.Item key="8" icon={<LogoutOutlined />} title={""}>
                            退出
                        </Menu.Item>
                    </Menu>
                </Sider>
                <Layout className="site-layout" style={{ padding: 0 }}>
                    <Content style={{ margin: '24px 16px 0', overflow: 'initial' }}  onClick={this.setCollapseContent}>
                        <div className="site-layout-background" style={{ padding: 24, minHeight: 360, textAlign: 'center' }}>
                            {this.routes}
                        </div>
                    </Content>
                    <Footer style={{ textAlign: 'center' }}>NetBlue @2020</Footer>
                </Layout>
            </Layout>
        )
    }
}

const mapStateToProps = state => ({
    application: state.application
})

const mapDispatchToProps = dispatch => ({
    actions: bindActionCreators(ApplicationActions, dispatch)
})

export default withRouter(connect(mapStateToProps, mapDispatchToProps)(MainView))