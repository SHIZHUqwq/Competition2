#!/usr/bin/env python3
import json
import random
import asyncio
from datetime import datetime


# 读取产品配置
def load_product_config():
    with open('product_config.json', 'r', encoding='utf-8') as f:
        return json.load(f)


class UniversalProductionLine:
    def __init__(self, product_type="refrigerator"):
        self.product_type = product_type
        self.config = load_product_config()[product_type]

        # 初始化6个机械臂的状态
        self.arms = {}
        for i in range(1, 7):  # 假设有6个机械臂
            self.arms[f"arm_{i}"] = {
                "name": f"机械臂{i}",
                "status": "空闲",  # 空闲、运行、故障
                "current_action": "待机",
                "progress": 0,
                "temperature": 25.0,
                "load": 0
            }

        # 分配机械臂到工作站
        for i, station in enumerate(self.config["workstations"]):
            arm_id = f"arm_{i + 1}"
            if arm_id in self.arms:
                self.arms[arm_id]["station"] = station["name"]
                self.arms[arm_id]["current_action"] = f"准备{station['name']}"

    def update_arm_status(self, arm_id, status, action, progress):
        """更新机械臂状态"""
        if arm_id in self.arms:
            self.arms[arm_id]["status"] = status
            self.arms[arm_id]["current_action"] = action
            self.arms[arm_id]["progress"] = progress
            # 模拟温度变化
            self.arms[arm_id]["temperature"] = round(20 + random.random() * 15, 1)
            self.arms[arm_id]["load"] = random.randint(0, 100)

    def predict_arm_problems(self):
        """预测机械臂可能出现的问题"""
        predictions = []

        for arm_id, arm_data in self.arms.items():
            # 规则1：温度太高可能故障
            if arm_data["temperature"] > 32:
                predictions.append({
                    "arm_id": arm_id,
                    "problem": "高温风险",
                    "confidence": "高",
                    "suggestion": "建议检查冷却系统"
                })

            # 规则2：负载太重可能故障
            if arm_data["load"] > 85:
                predictions.append({
                    "arm_id": arm_id,
                    "problem": "过载风险",
                    "confidence": "中",
                    "suggestion": "建议调整工作节奏"
                })

            # 规则3：运行时间太长需要维护
            if arm_data["status"] == "运行" and arm_data["progress"] > 80:
                predictions.append({
                    "arm_id": arm_id,
                    "problem": "需要维护",
                    "confidence": "低",
                    "suggestion": "本轮工作完成后建议保养"
                })

        return predictions

    def simulate_production(self):
        """模拟生产过程"""
        # 随机更新一个机械臂的状态，模拟真实生产
        active_arms = [arm_id for arm_id, arm in self.arms.items() if arm.get("station")]
        if active_arms:
            random_arm = random.choice(active_arms)

            # 随机改变状态
            status = random.choice(["空闲", "运行", "运行", "运行"])  # 运行的概率更高
            progress = 0 if status == "空闲" else random.randint(0, 100)
            action = "待机" if status == "空闲" else f"进行{self.arms[random_arm].get('station', '')}"

            self.update_arm_status(random_arm, status, action, progress)


# 修改原来的IndustrialServer类
class EnhancedIndustrialServer:
    def __init__(self):
        self.production_line = UniversalProductionLine()
        self.connected_clients = set()

    async def handle_client(self, websocket, path):
        self.connected_clients.add(websocket)
        print("新客户端连接")

        try:
            # 每秒发送一次数据
            while True:
                # 更新生产线状态
                self.production_line.simulate_production()

                # 准备要发送的数据
                data = {
                    "type": "real_time_data",
                    "arms": self.production_line.arms,
                    "predictions": self.production_line.predict_arm_problems(),
                    "product_type": self.production_line.product_type
                }

                await websocket.send(json.dumps(data))
                await asyncio.sleep(1)  # 每秒更新一次

        except Exception as e:
            print(f"错误: {e}")
        finally:
            self.connected_clients.remove(websocket)


# 启动服务器
async def main():
    server = EnhancedIndustrialServer()
    print("服务器启动在 ws://localhost:8765")

    # 这里需要websockets库，确保已经安装
    import websockets
    async with websockets.serve(server.handle_client, "localhost", 8765):
        await asyncio.Future()  # 永久运行


if __name__ == "__main__":
    asyncio.run(main())