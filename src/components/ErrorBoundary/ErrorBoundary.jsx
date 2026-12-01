import React, { Component } from 'react'
import { Button } from 'antd'

// iOS 微信 WKWebView 里偶发的空数据/异常响应，可能让某个子组件在 render 阶段
// 抛异常。React 16+ 未捕获的渲染异常会卸载整棵组件树，表现为整页白屏。
// 这里兜底显示可读的错误信息和返回入口，避免用户只看到白屏。
class ErrorBoundary extends Component {
    state = { hasError: false, error: null }

    static getDerivedStateFromError(error) {
        return { hasError: true, error }
    }

    componentDidCatch(error, info) {
        console.error('ErrorBoundary', error, info)
    }

    render() {
        if (this.state.hasError) {
            const msg = this.state.error && (this.state.error.message || String(this.state.error))
            return (
                <div style={{ padding: 60, textAlign: 'center', color: '#666' }}>
                    <h3>页面加载出错</h3>
                    <p style={{ color: '#999', wordBreak: 'break-all' }}>{msg}</p>
                    <div style={{ marginTop: 16 }}>
                        <Button type="primary" onClick={() => window.location.reload()}>重新加载</Button>
                        <Button style={{ marginLeft: 12 }} onClick={() => window.location.replace('/homepage')}>返回我的课程</Button>
                    </div>
                </div>
            )
        }
        return this.props.children
    }
}

export default ErrorBoundary
